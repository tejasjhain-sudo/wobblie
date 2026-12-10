import { S3Client, GetObjectCommand } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

const s3Bucket = process.env.S3_MEDIA_BUCKET;
const s3Region = process.env.AWS_REGION || 'ap-south-1';
const s3 = s3Bucket ? new S3Client({ region: s3Region }) : null;

export async function resolveMediaUrl(keyOrUrl: string | null | undefined): Promise<string | null> {
  if (!keyOrUrl) return null;
  if (!keyOrUrl.startsWith('uploads/')) return keyOrUrl;
  if (!s3 || !s3Bucket) return null;
  try {
    return await getSignedUrl(s3, new GetObjectCommand({ Bucket: s3Bucket, Key: keyOrUrl }), {
      expiresIn: 3600,
    });
  } catch {
    return null;
  }
}
