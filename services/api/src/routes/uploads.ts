import { Router } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import multer from 'multer';
import { S3Client, PutObjectCommand, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { requireAuth } from '../middleware/auth.js';

export const uploadsRouter = Router();

const ALLOWED_MIME_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_SIZE = 50 * 1024 * 1024; // 50 MB
const s3Bucket = process.env.S3_MEDIA_BUCKET;
const s3Region = process.env.AWS_REGION || 'ap-south-1';
const s3 = s3Bucket ? new S3Client({ region: s3Region }) : null;

const uploadMemory = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_VIDEO_SIZE },
});

uploadsRouter.post('/direct', requireAuth, uploadMemory.single('file'), async (req, res) => {
  if (!s3 || !s3Bucket) {
    res.status(503).json({ error: 'S3 storage is not configured' });
    return;
  }
  const file = req.file;
  if (!file) {
    res.status(400).json({ error: 'No file provided' });
    return;
  }
  const purpose = ['avatar', 'post', 'cover', 'reel'].includes(String(req.body?.purpose || ''))
    ? String(req.body.purpose)
    : 'post';
  const ext = ALLOWED_MIME_TYPES[file.mimetype];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported file type. Use JPEG/PNG/WebP/GIF or MP4/WebM.' });
    return;
  }
  const maxSize = purpose === 'reel' ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
  if (file.size <= 0 || file.size > maxSize) {
    res.status(400).json({
      error: `File size must be between 1 byte and ${purpose === 'reel' ? '50 MB' : '5 MB'}.`,
    });
    return;
  }
  const key = `uploads/${req.user!.id}/${purpose}/${crypto.randomUUID()}.${ext}`;
  await s3.send(
    new PutObjectCommand({
      Bucket: s3Bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype,
    })
  );
  res.json({ key });
});

uploadsRouter.post('/presign', requireAuth, async (req, res) => {
  if (!s3 || !s3Bucket) {
    res.status(503).json({ error: 'S3 storage is not configured' });
    return;
  }

  const contentType = String(req.body?.contentType || '');
  const sizeBytes = Number(req.body?.sizeBytes || 0);
  const purpose = ['avatar', 'post', 'cover', 'reel'].includes(req.body?.purpose)
    ? String(req.body.purpose)
    : 'post';

  const ext = ALLOWED_MIME_TYPES[contentType];
  if (!ext) {
    res.status(400).json({ error: 'Unsupported file type. Use JPEG/PNG/WebP/GIF or MP4/WebM.' });
    return;
  }

  const maxSize = purpose === 'reel' ? MAX_VIDEO_SIZE : MAX_IMAGE_SIZE;
  if (sizeBytes <= 0 || sizeBytes > maxSize) {
    res.status(400).json({
      error: `File size must be between 1 byte and ${purpose === 'reel' ? '50 MB' : '5 MB'}.`,
    });
    return;
  }

  const key = `uploads/${req.user!.id}/${purpose}/${crypto.randomUUID()}.${ext}`;
  const command = new PutObjectCommand({
    Bucket: s3Bucket,
    Key: key,
    ContentType: contentType,
  });

  const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
  res.json({ uploadUrl, key });
});

uploadsRouter.get('/view', requireAuth, async (req, res) => {
  if (!s3 || !s3Bucket) {
    res.status(503).json({ error: 'S3 storage is not configured' });
    return;
  }

  const key = String(req.query.key || '');
  if (!key.startsWith('uploads/')) {
    res.status(400).json({ error: 'Invalid object key' });
    return;
  }

  const command = new GetObjectCommand({ Bucket: s3Bucket, Key: key });
  const url = await getSignedUrl(s3, command, { expiresIn: 900 });
  res.json({ url });
});

const uploadDir = path.resolve(process.env.UPLOAD_DIR || './uploads');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: MAX_IMAGE_SIZE },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  },
});

uploadsRouter.post('/', requireAuth, upload.single('file'), (req, res) => {
  if (!req.file) {
    res.status(400).json({ error: 'No image file provided' });
    return;
  }
  const baseUrl = process.env.API_PUBLIC_URL || 'http://localhost:4000';
  res.status(201).json({ url: `${baseUrl}/uploads/${req.file.filename}` });
});
