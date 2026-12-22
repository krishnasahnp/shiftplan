import 'server-only';
import nodemailer from 'nodemailer';

export function isSmtpConfigured(): boolean {
  return Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS);
}

export function getMailer() {
  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT ?? 587),
    secure: Number(process.env.SMTP_PORT) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
    pool: true,
    maxConnections: 3,
  });
}

export function renderBrandedEmailHtml(title: string, bodyHtml: string): string {
  return `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; background: #f7f9fc; padding: 24px;">
      <div style="background: #004aad; color: #ffffff; padding: 20px 24px; border-radius: 16px 16px 0 0;">
        <h2 style="margin: 0; font-size: 20px;">ShiftPlan</h2>
      </div>
      <div style="background: #ffffff; padding: 24px; border-radius: 0 0 16px 16px; border: 1px solid #e3e8f0;">
        <h3 style="margin-top: 0; color: #141b2d;">${title}</h3>
        <div style="color: #334155; font-size: 14px; line-height: 1.6;">${bodyHtml}</div>
        <hr style="border: none; border-top: 1px solid #e3e8f0; margin: 24px 0;" />
        <p style="font-size: 12px; color: #64748b; margin: 0;">Sent by ShiftPlan · Product by Inflancer</p>
      </div>
    </div>
  `;
}

export async function sendEmailWithAttachments(opts: {
  to: string[];
  subject: string;
  html: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}) {
  if (!isSmtpConfigured()) {
    return { ok: false, skipped: true, reason: 'SMTP not configured' };
  }
  const mailer = getMailer();
  const info = await mailer.sendMail({
    from: process.env.SMTP_FROM || 'ShiftPlan <yatra.firebase@gmail.com>',
    to: opts.to.join(', '),
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments,
  });
  return { ok: true, messageId: info.messageId };
}
