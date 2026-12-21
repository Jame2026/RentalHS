import nodemailer from "nodemailer";

export type Mail = {
  to: string;
  subject: string;
  text: string;
  attachment: { filename: string; content: Uint8Array };
};

// Null until the mail server is set in the environment.
export function mailSender() {
  const { SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM } =
    process.env;
  if (!SMTP_HOST || !SMTP_FROM) return null;
  const port = Number(SMTP_PORT || 587);
  const local = SMTP_HOST === "127.0.0.1" || SMTP_HOST === "localhost";
  return async ({ to, subject, text, attachment }: Mail) => {
    const transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      // The agreement holds personal data, so never send it unencrypted.
      requireTLS: port !== 465 && !local,
      auth: SMTP_USER ? { user: SMTP_USER, pass: SMTP_PASSWORD } : undefined,
      connectionTimeout: 10_000,
      greetingTimeout: 10_000,
      socketTimeout: 20_000,
    });
    await transport.sendMail({
      from: SMTP_FROM,
      to,
      subject,
      text,
      attachments: [
        {
          filename: attachment.filename,
          content: Buffer.from(attachment.content),
          contentType: "application/pdf",
        },
      ],
    });
  };
}
