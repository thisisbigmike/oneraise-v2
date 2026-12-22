import "server-only";
import { Resend } from "resend";
import { run } from "./db";
import { reportError } from "./rollbar";
import { SITE_URL } from "@/lib/site";

/**
 * Outgoing email through Resend. RESEND_API_KEY is set for Production only,
 * so local work and previews never email real people; in development the
 * auth pages show their links on screen instead (PREVIEW_LINKS).
 *
 * Every message is one short layout: the logo, a heading, a few paragraphs and
 * at most one button, sent as both plain text and HTML.
 */

const key = process.env.RESEND_API_KEY;
const resend = key ? new Resend(key) : null;
const FROM = process.env.ONERAISE_MAIL_FROM ?? "OneRaise <no-reply@oneraiseapp.com>";

export interface Mail {
  to: string;
  subject: string;
  heading: string;
  paragraphs: string[];
  /** A path on the site (made absolute here) or a full URL. */
  action?: { label: string; href: string };
  /** Why they got it, e.g. which setting to change. */
  footnote?: string;
}

// Mail apps drop SVG, so the logo is a PNG from public/, three times the size it's shown at. It sits on a cream
// panel the colour of the message, so the green still reads where a dark mode darkens everything around it.
const LOGO = { src: `${SITE_URL}/brand/logo-on-cream.png`, width: 158, height: 48 };

const absolute = (href: string) => (href.startsWith("http") ? href : `${SITE_URL}${href}`);
const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function render(mail: Mail) {
  const link = mail.action && absolute(mail.action.href);
  const text = [
    mail.heading,
    "",
    ...mail.paragraphs.flatMap((p) => [p, ""]),
    ...(link ? [`${mail.action!.label}: ${link}`, ""] : []),
    ...(mail.footnote ? [mail.footnote, ""] : []),
    "OneRaise · Money follows the work",
  ].join("\n");
  const html = `<!doctype html><html><body style="margin:0;background:#F7F5EF;font-family:-apple-system,Segoe UI,Inter,Arial,sans-serif;color:#1C1917">
<div style="max-width:520px;margin:0 auto;padding:32px 20px">
<a href="${SITE_URL}" style="display:block;width:${LOGO.width}px;margin-bottom:16px;text-decoration:none"><img src="${LOGO.src}" width="${LOGO.width}" height="${LOGO.height}" alt="OneRaise" style="display:block;border:0;font-family:Georgia,serif;font-size:22px;font-weight:600;color:#166534"></a>
<div style="background:#FCFBF6;border:1px solid #E7E2D6;border-radius:14px;padding:28px">
<h1 style="font-family:Georgia,serif;font-size:24px;line-height:1.25;margin:0 0 16px">${escape(mail.heading)}</h1>
${mail.paragraphs.map((p) => `<p style="font-size:15px;line-height:1.6;margin:0 0 14px;color:#44403C">${escape(p)}</p>`).join("\n")}
${link ? `<p style="margin:22px 0 6px"><a href="${escape(link)}" style="display:inline-block;background:#166534;color:#F7F5EF;text-decoration:none;font-weight:600;font-size:15px;padding:12px 22px;border-radius:999px">${escape(mail.action!.label)}</a></p>
<p style="font-size:12px;line-height:1.5;color:#78716C;margin:12px 0 0;word-break:break-all">Or open ${escape(link)}</p>` : ""}
</div>
${mail.footnote ? `<p style="font-size:12px;line-height:1.5;color:#78716C;margin:16px 4px 0">${escape(mail.footnote)}</p>` : ""}
</div></body></html>`;
  return { text, html };
}

/** Record a send for Admin → Emails. Logging must never stop the email itself. */
async function log(mail: Mail, status: "sent" | "failed", providerId: string | null, error: string | null) {
  await run(
    "INSERT INTO email_log (at, to_email, subject, status, provider_id, error) VALUES (?, ?, ?, ?, ?, ?)",
    Date.now(),
    mail.to,
    mail.subject,
    status,
    providerId,
    error,
  ).catch((e) => console.error("email_log insert failed", e));
}

/** Send one message. False when mail is off here or Resend refused it; failures go to Rollbar, never to the caller. */
export async function sendMail(mail: Mail): Promise<boolean> {
  if (!resend) {
    console.info(`[mail off] "${mail.subject}" to ${mail.to}`);
    return false;
  }
  try {
    const { data, error } = await resend.emails.send({ from: FROM, to: mail.to, subject: mail.subject, ...render(mail) });
    if (error) throw new Error(`Resend: ${error.name}: ${error.message}`);
    await log(mail, "sent", data?.id ?? null, null);
    return true;
  } catch (error) {
    await log(mail, "failed", null, (error as Error).message?.slice(0, 500) ?? String(error));
    await reportError(error, { mail: mail.subject });
    return false;
  }
}

export { render as renderMail };
