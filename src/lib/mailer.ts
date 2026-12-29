import nodemailer from 'nodemailer';
import { Resend } from 'resend';

// Sends through Resend when RESEND_API_KEY is set, otherwise through Gmail SMTP.
// Sender address for Resend: RESEND_FROM (must be on a domain verified in Resend).

export interface MailAttachment {
  filename: string;
  content: Buffer;
}

export interface MailInput {
  fromName?: string;
  to: string | string[];
  subject: string;
  html: string;
  attachments?: MailAttachment[];
}

export function mailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY || process.env.GMAIL_USER);
}

export async function sendMail({ fromName = 'Makay Beach Club', to, subject, html, attachments = [] }: MailInput) {
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const fromEmail = process.env.RESEND_FROM ?? 'no-reply@makaybeachclub.com';
    const { error } = await new Resend(resendKey).emails.send({
      from: `${fromName} <${fromEmail}>`,
      to,
      subject,
      html,
      replyTo: process.env.GMAIL_USER || undefined,
      attachments: attachments.map(a => ({ filename: a.filename, content: a.content })),
    });
    if (error) throw new Error(`Resend: ${error.message}`);
    return;
  }

  await nodemailer.createTransport({
    host: 'smtp.gmail.com',
    port: 587,
    secure: false,
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_APP_PASSWORD },
  }).sendMail({
    from: `${fromName} <${process.env.GMAIL_USER}>`,
    to,
    subject,
    html,
    attachments,
  });
}
