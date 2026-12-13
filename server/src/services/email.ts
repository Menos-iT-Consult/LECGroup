import nodemailer from 'nodemailer';

type SmtpConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  password: string;
};

export type InlineEmailAttachment = {
  filename: string;
  content: Buffer;
  cid: string;
};

function hasSmtpSettings(): boolean {
  return Boolean(process.env.SMTP_USER || process.env.SMTP_PASSWORD);
}

function getSmtpConfig(): SmtpConfig {
  const user = process.env.SMTP_USER?.trim();
  const password = process.env.SMTP_PASSWORD;
  if (!user || !password) throw new Error('SMTP_USER and SMTP_PASSWORD are required for SMTP delivery');

  const host = process.env.SMTP_HOST?.trim() || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT || 465);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('SMTP_PORT must be a valid port number');

  const secureValue = process.env.SMTP_SECURE?.trim().toLowerCase();
  if (secureValue && !['true', 'false'].includes(secureValue)) throw new Error('SMTP_SECURE must be true or false');

  return {
    host,
    port,
    secure: secureValue ? secureValue === 'true' : port === 465,
    user,
    password
  };
}

export function getEmailDeliveryStatus(): { ready: boolean; detail: string } {
  if (hasSmtpSettings()) {
    try {
      getSmtpConfig();
      return { ready: true, detail: 'SMTP credentials configured' };
    } catch (error: unknown) {
      return {
        ready: false,
        detail: error instanceof Error ? error.message : 'SMTP configuration is invalid'
      };
    }
  }
  if (process.env.RESEND_API_KEY) return { ready: true, detail: 'Resend configured' };
  return { ready: false, detail: 'Configure Gmail SMTP or RESEND_API_KEY' };
}

export async function sendEmail(
  to: string,
  subject: string,
  body: string,
  html?: string,
  attachments: InlineEmailAttachment[] = []
): Promise<{ sent: boolean }> {
  if (hasSmtpSettings()) {
    const config = getSmtpConfig();
    const transporter = nodemailer.createTransport({
      host: config.host,
      port: config.port,
      secure: config.secure,
      auth: { user: config.user, pass: config.password }
    });
    await transporter.sendMail({
      from: process.env.EMAIL_FROM || `Success Africa <${config.user}>`,
      to,
      subject,
      text: body,
      html,
      attachments: attachments.map(attachment => ({
        filename: attachment.filename,
        content: attachment.content,
        contentType: 'image/png',
        cid: attachment.cid
      }))
    });
    return { sent: true };
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return { sent: false };
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      from: process.env.EMAIL_FROM || 'Success Africa <noreply@successafricasummit.com>',
      to: [to],
      subject,
      text: body,
      html,
      attachments: attachments.map(attachment => ({
        filename: attachment.filename,
        content: attachment.content.toString('base64'),
        content_type: 'image/png',
        content_id: attachment.cid
      }))
    })
  });
  if (!response.ok) throw new Error(`Email provider returned ${response.status}`);
  return { sent: true };
}
