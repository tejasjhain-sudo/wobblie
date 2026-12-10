import { SESClient, SendEmailCommand } from '@aws-sdk/client-ses';

const sesRegion = process.env.AWS_REGION || 'ap-south-1';
const ses = new SESClient({ region: sesRegion });

export async function sendVerificationOtpEmail(toEmail: string, otp: string): Promise<void> {
  const fromEmail = process.env.SES_FROM_EMAIL;
  if (!fromEmail) {
    throw new Error('SES_FROM_EMAIL is not configured');
  }

  const subject = `${otp} is your ECHO verification code`;
  const textBody = `Your ECHO verification code is: ${otp}\n\nThis code expires in 10 minutes. If you did not request this, you can safely ignore this email.\n\nECHO — Be heard. Find your people.`;
  const htmlBody = `
    <!DOCTYPE html>
    <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <title>Your ECHO verification code</title>
      </head>
      <body style="margin: 0; padding: 0; background-color: #F7F7F4; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #191A18;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #F7F7F4; padding: 40px 16px;">
          <tr>
            <td align="center">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width: 480px; background-color: #FFFFFF; border: 1px solid #E5E5E1; border-radius: 16px; overflow: hidden;">
                <tr>
                  <td style="padding: 28px 32px 20px; border-bottom: 1px solid #E5E5E1;">
                    <table role="presentation" cellspacing="0" cellpadding="0">
                      <tr>
                        <td style="vertical-align: middle; padding-right: 10px;">
                          <div style="width: 32px; height: 32px; border-radius: 8px; background-color: #3457D5; text-align: center; line-height: 32px; color: #FFFFFF; font-weight: 700; font-size: 16px;">
                            E
                          </div>
                        </td>
                        <td style="vertical-align: middle;">
                          <span style="font-size: 18px; font-weight: 700; letter-spacing: -0.02em; color: #191A18;">ECHO</span>
                        </td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 28px 32px;">
                    <h1 style="margin: 0 0 8px; font-size: 20px; font-weight: 600; color: #191A18; letter-spacing: -0.01em;">
                      Verify your email address
                    </h1>
                    <p style="margin: 0 0 24px; font-size: 14px; line-height: 1.6; color: #777A76;">
                      Enter this 6-digit verification code to continue signing in to ECHO.
                    </p>
                    <div style="background-color: #F7F7F4; border: 1px solid #E5E5E1; border-radius: 12px; padding: 18px 20px; text-align: center; margin-bottom: 24px;">
                      <span style="font-size: 32px; font-weight: 700; letter-spacing: 8px; color: #3457D5; font-variant-numeric: tabular-nums;">
                        ${otp}
                      </span>
                    </div>
                    <p style="margin: 0; font-size: 12px; line-height: 1.5; color: #777A76;">
                      This code expires in 10 minutes. If you didn&apos;t request this email, you can safely ignore it.
                    </p>
                  </td>
                </tr>
                <tr>
                  <td style="padding: 16px 32px; background-color: #F7F7F4; border-top: 1px solid #E5E5E1; font-size: 11px; color: #777A76;">
                    ECHO · Be heard. Find your people.
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
    </html>
  `;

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
}
