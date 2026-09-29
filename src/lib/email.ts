import "server-only";

/**
 * Transactional email. Uses the Resend HTTP API when RESEND_API_KEY and EMAIL_FROM are set.
 * Without them, messages are written to the server log in development only, so local sign-up
 * and password-reset flows remain testable; in production the absence of a provider is an
 * explicit, surfaced configuration gap (see /admin/health) and email verification is not
 * required at sign-in (src/lib/auth.ts).
 */
export function emailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);
}

export type EmailMessage = { to: string; subject: string; text: string; html: string };

export async function sendEmail(msg: EmailMessage): Promise<{ delivered: boolean }> {
  if (emailConfigured()) {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: process.env.EMAIL_FROM,
        to: [msg.to],
        subject: msg.subject,
        text: msg.text,
        html: msg.html,
      }),
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) {
      // Never log the message body (it contains a one-time link).
      console.error(`Email delivery failed: HTTP ${res.status}`);
      throw new Error("Email delivery failed");
    }
    return { delivered: true };
  }
  if (process.env.NODE_ENV !== "production") {
    console.info(`[dev email] to=${msg.to} subject="${msg.subject}"\n${msg.text}`);
    return { delivered: false };
  }
  console.warn("Email provider not configured; message not sent.");
  return { delivered: false };
}

function escapeHtml(s: string): string {
  return s.replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!,
  );
}

export function actionEmail(opts: {
  heading: string;
  body: string;
  actionLabel: string;
  url: string;
}): Omit<EmailMessage, "to" | "subject"> {
  const text = `${opts.heading}\n\n${opts.body}\n\n${opts.actionLabel}: ${opts.url}\n\nIf you did not request this, you can ignore this email.\n\n— PreLaw Advisor`;
  const html = `<!doctype html><html><body style="font-family:system-ui,sans-serif;color:#242424;background:#f3f5f8;padding:24px">
<div style="max-width:520px;margin:auto;background:#fff;border:1px solid #dedad4;border-radius:12px;padding:28px">
<p style="font-family:system-ui,sans-serif;font-weight:600;font-size:18px;margin:0 0 12px;color:#1f52a8">PreLaw Advisor</p>
<h1 style="font-size:18px;margin:0 0 12px">${escapeHtml(opts.heading)}</h1>
<p style="line-height:1.55">${escapeHtml(opts.body)}</p>
<p><a href="${escapeHtml(opts.url)}" style="display:inline-block;background:#2b66c9;color:#fff;padding:10px 18px;border-radius:8px;text-decoration:none">${escapeHtml(opts.actionLabel)}</a></p>
<p style="font-size:13px;color:#6b6b6b">If you did not request this, you can ignore this email.</p>
</div></body></html>`;
  return { text, html };
}
