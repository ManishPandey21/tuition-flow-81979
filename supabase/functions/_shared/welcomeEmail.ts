import { escapeHtml } from "./emailSafety.ts";
import { getEmailConfiguration } from "./messagingSettings.ts";

const loginUrl = "https://locuslearningcentre.com/auth";

interface EmailPayload {
  to: { address: string; display_name: string };
  subject: string;
  html: string;
  attachments?: { file_name: string; content_type: string; content: string }[];
}

export const sendMail = async ({ to, subject, html, attachments }: EmailPayload) => {
  const { apiKey: mailerooApiKey, senderEmail, senderName } = await getEmailConfiguration();
  if (!mailerooApiKey) {
    throw new Error("MAILEROO_API_KEY not configured");
  }

  const response = await fetch("https://smtp.maileroo.com/api/v2/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${mailerooApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: { address: senderEmail, display_name: senderName },
      to: [to],
      subject,
      html,
      ...(attachments?.length ? { attachments } : {}),
    }),
  });

  if (!response.ok) {
    throw new Error('Email provider rejected delivery. Check saved email settings.');
  }

  return response.json();
};

export const brandedTemplate = (opts: {
  title: string;
  greeting: string;
  intro: string;
  username: string;
  password: string;
  bullets?: string[];
}) => `
  <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; color: #222;">
    <div style="background: #1e3a8a; color: #ffffff; padding: 24px; text-align: center; border-radius: 8px 8px 0 0;">
      <h1 style="margin: 0; font-size: 22px;">${escapeHtml(opts.title)}</h1>
      <p style="margin: 6px 0 0; opacity: 0.9;">Locus Learning Centre</p>
    </div>
    <div style="padding: 24px; border: 1px solid #eee; border-top: none; border-radius: 0 0 8px 8px;">
      <p>${escapeHtml(opts.greeting)}</p>
      <p>${escapeHtml(opts.intro)}</p>
      <div style="background: #f3f4f6; border-left: 4px solid #1e3a8a; padding: 16px; margin: 20px 0; border-radius: 4px;">
        <p style="margin: 0 0 8px;"><strong>Username / Email:</strong> ${escapeHtml(opts.username)}</p>
        <p style="margin: 0;"><strong>Temporary Password:</strong> <code style="background:#fff;padding:2px 6px;border-radius:4px;">${escapeHtml(opts.password)}</code></p>
      </div>
      <div style="text-align: center; margin: 24px 0;">
        <a href="${loginUrl}" style="display: inline-block; padding: 12px 24px; background: #1e3a8a; color: #ffffff; text-decoration: none; border-radius: 6px; font-weight: bold;">
          Log in to your portal
        </a>
      </div>
      <p style="color:#b91c1c;"><strong>Important:</strong> For your security, please change your password immediately after your first login.</p>
      ${opts.bullets ? `<ul style="color:#444;">${opts.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}</ul>` : ""}
      <hr style="border: none; border-top: 1px solid #eee; margin: 24px 0;">
      <p style="font-size:12px;color:#888;">If you did not expect this email, please contact the school administration.</p>
      <p style="margin-top:16px;">Best regards,<br>School Administration<br>Locus Learning Centre</p>
    </div>
  </div>
`;
