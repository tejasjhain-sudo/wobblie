import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

const sesRegion = process.env.AWS_REGION || 'ap-south-1';
const ses = new SESClient({ region: sesRegion });

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderBrandedEmail(opts: {
  preheader: string;
  heading: string;
  intro: string;
  bodyHtml: string;
  footerNote?: string;
}): string {
  const { preheader, heading, intro, bodyHtml, footerNote } = opts;
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(heading)}</title>
  </head>
  <body style="margin:0;padding:0;background-color:#F7F7F4;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#191A18;">
    <div style="display:none;max-height:0;overflow:hidden;opacity:0;">${escapeHtml(preheader)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#F7F7F4;padding:32px 14px;">
      <tr>
        <td align="center">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background-color:#FFFFFF;border:1px solid #E5E5E1;border-radius:20px;overflow:hidden;box-shadow:0 8px 30px rgba(25,26,24,0.06);">
            <tr>
              <td style="padding:24px 28px;background:linear-gradient(135deg,#6D28D9 0%,#4F46E5 55%,#F97316 100%);color:#FFFFFF;">
                <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
                  <tr>
                    <td style="vertical-align:middle;">
                      <span style="display:inline-block;width:30px;height:30px;border-radius:9px;background:rgba(255,255,255,0.2);text-align:center;line-height:30px;font-weight:800;font-size:15px;color:#FFFFFF;vertical-align:middle;margin-right:10px;">E</span>
                      <span style="font-size:18px;font-weight:800;letter-spacing:-0.02em;vertical-align:middle;">WOBELI</span>
                    </td>
                    <td align="right" style="font-size:11px;font-weight:600;letter-spacing:0.06em;text-transform:uppercase;opacity:0.9;">
                      Account Security
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
            <tr>
              <td style="padding:28px;">
                <h1 style="margin:0 0 10px;font-size:20px;font-weight:700;color:#191A18;letter-spacing:-0.015em;">
                  ${escapeHtml(heading)}
                </h1>
                <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#555853;">
                  ${escapeHtml(intro)}
                </p>
                ${bodyHtml}
                <p style="margin:22px 0 0;font-size:12px;line-height:1.55;color:#777A76;">
                  ${escapeHtml(
                    footerNote ||
                      'If you did not initiate this request, you can ignore this email or review your active sessions in ECHO Settings.'
                  )}
                </p>
              </td>
            </tr>
            <tr>
              <td style="padding:16px 28px;background-color:#F7F7F4;border-top:1px solid #E5E5E1;font-size:11px;color:#777A76;">
                ECHO · Signal &amp; Resonance · Never share your verification codes with anyone.
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>`;
}

function renderMetadataBox(ipAddress?: string | null, deviceLabel?: string | null, when?: Date): string {
  const timestamp = (when || new Date()).toUTCString();
  return `<div style="margin-top:18px;padding:14px 16px;border-radius:12px;background-color:#F7F7F4;border:1px solid #E5E5E1;font-size:12px;color:#555853;line-height:1.6;">
    <div><strong>When:</strong> ${escapeHtml(timestamp)}</div>
    <div><strong>Device:</strong> ${escapeHtml(deviceLabel || 'Unknown device')}</div>
    <div><strong>Approximate IP:</strong> ${escapeHtml(ipAddress || 'Unavailable')}</div>
  </div>`;
}

async function sendEmail(toEmail: string, subject: string, textBody: string, htmlBody: string, required = true): Promise<void> {
  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!fromEmail) {
    if (required) {
      throw new Error('SES_FROM_EMAIL is not configured');
    }
    console.warn(`[email] Skipping optional email (${subject}) because SES_FROM_EMAIL is not set.`);
    return;
  }

  try {
    await ses.send(
      new SendEmailCommand({
        Source: `ECHO <${fromEmail}>`,
        Destination: { ToAddresses: [toEmail] },
        Message: {
          Subject: { Data: subject, Charset: 'UTF-8' },
          Body: {
            Text: { Data: textBody, Charset: 'UTF-8' },
            Html: { Data: htmlBody, Charset: 'UTF-8' },
          },
        },
      })
    );
  } catch (err) {
    if (required) throw err;
    console.error(`[email] Non-blocking email failed (${subject}):`, (err as Error).message);
  }
}

export async function sendVerificationOtpEmail(toEmail: string, otp: string): Promise<void> {
  const subject = `${otp} is your ECHO verification code`;
  const textBody = `Your ECHO verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.\n\nECHO — Be heard. Find your people.`;
  const htmlBody = renderBrandedEmail({
    preheader: `Your verification code is ${otp}`,
    heading: 'Verify your email address',
    intro: 'Enter this 6-digit verification code to continue signing in to ECHO.',
    bodyHtml: `<div style="background-color:#F7F7F4;border:1px solid #E5E5E1;border-radius:14px;padding:18px 20px;text-align:center;">
      <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#4F46E5;font-variant-numeric:tabular-nums;">${escapeHtml(otp)}</span>
    </div>`,
    footerNote: 'This code expires in 10 minutes. If you did not request this email, you can safely ignore it.',
  });
  await sendEmail(toEmail, subject, textBody, htmlBody, true);
}

export async function sendAccountActionCodeEmail(opts: {
  toEmail: string;
  otp: string;
  actionLabel: string;
  ipAddress?: string | null;
  deviceLabel?: string | null;
}): Promise<void> {
  const subject = `${opts.otp} is your ECHO security code (${opts.actionLabel})`;
  const textBody = `Your ECHO security code to ${opts.actionLabel} is: ${opts.otp}\n\nExpires in 10 minutes. Single-use only.\nDevice: ${opts.deviceLabel || 'Unknown'}\nIP: ${opts.ipAddress || 'Unavailable'}\n\nIf you didn't request this, change your password immediately.`;
  const htmlBody = renderBrandedEmail({
    preheader: `${opts.otp} — ECHO code for ${opts.actionLabel}`,
    heading: `Confirm: ${opts.actionLabel}`,
    intro: `Use the 6-digit one-time code below to authorize "${opts.actionLabel}" on your ECHO account. This code expires in 10 minutes and can only be used once.`,
    bodyHtml: `<div style="background-color:#F7F7F4;border:1px solid #E5E5E1;border-radius:14px;padding:18px 20px;text-align:center;">
      <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#4F46E5;font-variant-numeric:tabular-nums;">${escapeHtml(opts.otp)}</span>
    </div>${renderMetadataBox(opts.ipAddress, opts.deviceLabel)}`,
    footerNote: "Didn't request this? Do not share this code with anyone and update your password immediately.",
  });
  await sendEmail(opts.toEmail, subject, textBody, htmlBody, true);
}

export async function sendPasswordChangedEmail(opts: {
  toEmail: string;
  username?: string | null;
  ipAddress?: string | null;
  deviceLabel?: string | null;
  lockUrl: string;
}): Promise<void> {
  const subject = 'Your ECHO password was changed';
  const textBody = `Hi ${opts.username ? '@' + opts.username : 'there'},\n\nYour ECHO password was just changed and all other active sessions were signed out.\nDevice: ${opts.deviceLabel || 'Unknown'}\nIP: ${opts.ipAddress || 'Unavailable'}\n\nIf this wasn't you, lock your account and reset access immediately:\n${opts.lockUrl}`;
  const htmlBody = renderBrandedEmail({
    preheader: 'Security alert: your ECHO password was changed',
    heading: 'Your password was changed',
    intro: `Hi ${opts.username ? '@' + opts.username : 'there'}, your ECHO password was updated and all other active sessions were signed out for your protection.`,
    bodyHtml: `${renderMetadataBox(opts.ipAddress, opts.deviceLabel)}
    <div style="margin-top:20px;text-align:center;">
      <a href="${escapeHtml(opts.lockUrl)}" style="display:inline-block;padding:12px 22px;border-radius:12px;background-color:#DC2626;color:#FFFFFF;font-size:14px;font-weight:700;text-decoration:none;">
        This wasn&apos;t me — Lock my account
      </a>
    </div>`,
    footerNote: 'If you made this change, no further action is needed.',
  });
  await sendEmail(opts.toEmail, subject, textBody, htmlBody, false);
}

export async function sendUsernameChangedEmail(opts: {
  toEmail: string;
  oldUsername: string;
  newUsername: string;
  ipAddress?: string | null;
  deviceLabel?: string | null;
}): Promise<void> {
  const subject = `Your ECHO handle is now @${opts.newUsername}`;
  const textBody = `Your ECHO username was changed from @${opts.oldUsername} to @${opts.newUsername}.\nYour old handle @${opts.oldUsername} is held temporarily and redirects to your new profile.\nDevice: ${opts.deviceLabel || 'Unknown'}\nIP: ${opts.ipAddress || 'Unavailable'}`;
  const htmlBody = renderBrandedEmail({
    preheader: `Handle updated to @${opts.newUsername}`,
    heading: 'Your username was updated',
    intro: `Your ECHO handle changed from @${opts.oldUsername} to @${opts.newUsername}. Your previous handle is held for 14 days and old profile links will redirect automatically.`,
    bodyHtml: `<div style="padding:16px;border-radius:14px;background-color:#F7F7F4;border:1px solid #E5E5E1;text-align:center;font-size:15px;font-weight:600;">
      <span style="color:#777A76;text-decoration:line-through;">@${escapeHtml(opts.oldUsername)}</span>
      <span style="margin:0 10px;color:#4F46E5;">→</span>
      <span style="color:#191A18;">@${escapeHtml(opts.newUsername)}</span>
    </div>${renderMetadataBox(opts.ipAddress, opts.deviceLabel)}`,
    footerNote: "If you didn't authorize this change, please reset your password and contact ECHO support.",
  });
  await sendEmail(opts.toEmail, subject, textBody, htmlBody, false);
}

export async function sendNewLoginAlertEmail(opts: {
  toEmail: string;
  username?: string | null;
  ipAddress?: string | null;
  deviceLabel?: string | null;
}): Promise<void> {
  const subject = 'New login to your ECHO account';
  const textBody = `A new sign-in to ${opts.username ? '@' + opts.username : 'your ECHO account'} was detected.\nDevice: ${opts.deviceLabel || 'Unknown'}\nIP: ${opts.ipAddress || 'Unavailable'}\n\nIf this wasn't you, open ECHO Settings > Security & Sessions to sign out all devices and change your password.`;
  const htmlBody = renderBrandedEmail({
    preheader: `New sign-in from ${opts.deviceLabel || 'a new device'}`,
    heading: 'New login detected',
    intro: `We noticed a sign-in to ${opts.username ? '@' + opts.username : 'your ECHO account'} from a device or location we haven't seen recently.`,
    bodyHtml: `${renderMetadataBox(opts.ipAddress, opts.deviceLabel)}`,
    footerNote: "If this was you, you're all set. If not, open Settings > Sessions & Devices and sign out everywhere immediately.",
  });
  await sendEmail(opts.toEmail, subject, textBody, htmlBody, false);
}

export async function sendAccountRecoveryEmail(opts: {
  toEmail: string;
  otp: string;
  ipAddress?: string | null;
  deviceLabel?: string | null;
}): Promise<void> {
  const subject = `${opts.otp} — Reset your ECHO password`;
  const textBody = `Use this 6-digit code to reset your ECHO password: ${opts.otp}\nExpires in 10 minutes.\nDevice: ${opts.deviceLabel || 'Unknown'}\nIP: ${opts.ipAddress || 'Unavailable'}`;
  const htmlBody = renderBrandedEmail({
    preheader: `${opts.otp} is your ECHO password recovery code`,
    heading: 'Reset your password',
    intro: 'Enter this 6-digit recovery code on the ECHO sign-in screen to choose a new password. The code expires in 10 minutes.',
    bodyHtml: `<div style="background-color:#F7F7F4;border:1px solid #E5E5E1;border-radius:14px;padding:18px 20px;text-align:center;">
      <span style="font-size:32px;font-weight:800;letter-spacing:8px;color:#4F46E5;font-variant-numeric:tabular-nums;">${escapeHtml(opts.otp)}</span>
    </div>${renderMetadataBox(opts.ipAddress, opts.deviceLabel)}`,
    footerNote: "If you didn't ask to reset your password, you can safely ignore this email — your password hasn't changed.",
  });
  await sendEmail(opts.toEmail, subject, textBody, htmlBody, true);
}
