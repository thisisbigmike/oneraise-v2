import "server-only";
import { all, get, run } from "./db";
import { sendMail } from "./mail";
import { readPrefs } from "./queries/donor";
import { longDate, stageNumber, usd } from "@/lib/format";

/**
 * The emails OneRaise sends. Account emails (verify, reset, unlock) and
 * donation receipts always go out; the rest follow each person's choices in
 * settings, with the same defaults the settings page shows. Callers run these
 * after the response (next/server `after`), once the change they report has
 * been saved.
 */

const firstName = (name: string) => name.split(" ")[0] || name;

/* ------------------------------------------------------------------ */
/* Account                                                             */
/* ------------------------------------------------------------------ */

export async function sendVerifyEmail(user: { name: string; email: string }, token: string) {
  await sendMail({
    to: user.email,
    subject: "Confirm your email for OneRaise",
    heading: `Confirm your email, ${firstName(user.name)}`,
    paragraphs: ["Confirming lets us reach you about the campaigns you back or run: reviews, releases and refunds.", "This link works once and expires in 30 minutes."],
    action: { label: "Confirm email", href: `/verify-email/confirm?token=${token}` },
    footnote: "If you didn't create a OneRaise account, ignore this email.",
  });
}

export async function sendResetEmail(user: { name: string; email: string }, token: string, { bySupport = false } = {}) {
  await sendMail({
    to: user.email,
    subject: "Reset your OneRaise password",
    heading: "Reset your password",
    paragraphs: [
      bySupport ? "OneRaise support sent you this link to choose a new password." : "Someone, hopefully you, asked to reset the password on this account.",
      `The link works once and expires in ${bySupport ? "24 hours" : "30 minutes"}. Saving a new password signs you out everywhere else.`,
    ],
    action: { label: "Choose a new password", href: `/reset-password?token=${token}` },
    footnote: "If you didn't ask for this, you can ignore it: your password hasn't changed.",
  });
}

export async function sendUnlockEmail(user: { name: string; email: string }, token: string) {
  await sendMail({
    to: user.email,
    subject: "Unlock your OneRaise account",
    heading: "Unlock your account",
    paragraphs: ["Sign-in was locked after several wrong passwords. This link unlocks it straight away.", "It works once and expires in an hour."],
    action: { label: "Unlock my account", href: `/locked-account/unlock?token=${token}` },
    footnote: "If these attempts weren't you, choose a new password after unlocking.",
  });
}

/** Sent when a Google account is first used to sign in to an existing account. */
export async function sendGoogleLinkedEmail(user: { name: string; email: string; role: string }) {
  await sendMail({
    to: user.email,
    subject: "You can now sign in to OneRaise with Google",
    heading: "Google sign-in is on",
    paragraphs: [
      `${user.name}, your OneRaise account was just signed in to with the Google account for ${user.email}. From now on that Google account opens it too, alongside your password.`,
    ],
    action: { label: "Review your account", href: user.role === "creator" ? "/creator/settings" : user.role === "admin" ? "/account/two-factor" : "/donor/settings" },
    footnote: "If this wasn't you, change your Google password, then choose a new OneRaise password and sign out other devices from your account.",
  });
}

/* ------------------------------------------------------------------ */
/* Donations                                                           */
/* ------------------------------------------------------------------ */

/** A receipt to the donor, and a note to the creator if they asked for one per donation. */
export async function notifyPledge(pledgeId: number) {
  const p = await get<{ amount: number; hide_name: number; escrow: number; slug: string; title: string; donor: string; donor_email: string | null; owner: string; owner_email: string; owner_prefs: string }>(
    `SELECT p.amount, p.hide_name, c.escrow, c.slug, c.title, du.name AS donor, du.email AS donor_email, ou.name AS owner, ou.email AS owner_email, ou.notify_prefs AS owner_prefs
     FROM pledges p JOIN campaigns c ON c.id = p.campaign_id JOIN creators cr ON cr.id = c.creator_id
     JOIN users ou ON ou.id = cr.owner_user_id LEFT JOIN users du ON du.id = p.user_id WHERE p.id = ?`,
    pledgeId,
  );
  if (!p) return;
  if (p.donor_email) {
    await sendMail({
      to: p.donor_email,
      subject: `Your ${usd(p.amount)} donation to ${p.title}`,
      heading: `Thank you, ${firstName(p.donor)}`,
      paragraphs: [
        `Your ${usd(p.amount)} donation to ${p.title} is recorded.`,
        p.escrow
          ? "It's held in escrow and released to the creator one stage at a time, only after they show that stage is done. You'll get a say before each release."
          : "It goes straight to the creator. This campaign doesn't use escrow, so OneRaise isn't holding your donation and can't refund it. For a refund, ask the creator.",
        ...(p.hide_name === 1
          ? ["The campaign's page shows it as Anonymous. The creator can still see your name. You can change this under your donations."]
          : []),
      ],
      action: { label: "See your donations", href: "/donor/donations" },
    });
  }
  if (readPrefs(p.owner_prefs).every_pledge ?? false) {
    await sendMail({
      to: p.owner_email,
      subject: `New donation: ${usd(p.amount)} to ${p.title}`,
      heading: `${usd(p.amount)} from ${p.donor}`,
      paragraphs: [
        p.escrow
          ? `A new donation to ${p.title} is now in escrow.`
          : `A new donation to ${p.title}. Less the 2.5% fee, it reaches your payout account in two working days.`,
        ...(p.hide_name === 1 ? ["They asked us to hide their name, so your campaign's page shows them as Anonymous. Please don't share it."] : []),
      ],
      action: { label: "Open your dashboard", href: "/creator" },
      footnote: "You get this because \"Every new donation\" is on in your settings.",
    });
  }
}

/** Donors who have an account, with their preferences, once each. */
async function donorsOf(campaignId: number) {
  return all<{ name: string; email: string; notify_prefs: string }>(
    `SELECT DISTINCT u.id, u.name, u.email, u.notify_prefs FROM pledges p JOIN users u ON u.id = p.user_id
     WHERE p.campaign_id = ? AND u.suspended_at IS NULL`,
    campaignId,
  );
}

/* ------------------------------------------------------------------ */
/* Stages                                                              */
/* ------------------------------------------------------------------ */

async function stage(milestoneId: number) {
  return get<{ id: number; campaign_id: number; position: number; label: string; amount: number; window_ends_at: number | null; title: string; slug: string }>(
    `SELECT m.id, m.campaign_id, m.position, m.label, m.amount, m.window_ends_at, c.title, c.slug
     FROM milestones m JOIN campaigns c ON c.id = m.campaign_id WHERE m.id = ?`,
    milestoneId,
  );
}

/** The creator says a stage is done: its donors can now review the evidence. */
export async function notifyStageSubmitted(milestoneId: number) {
  const m = await stage(milestoneId);
  if (!m?.window_ends_at) return;
  for (const d of await donorsOf(m.campaign_id)) {
    if (!(readPrefs(d.notify_prefs).window_closing ?? true)) continue;
    await sendMail({
      to: d.email,
      subject: `Review stage ${stageNumber(m.position)} of ${m.title}`,
      heading: `Stage ${stageNumber(m.position)} is ready for your review`,
      paragraphs: [
        `The creator of ${m.title} says "${m.label}" is done and has posted the evidence.`,
        `If something isn't right, raise a dispute before ${longDate(m.window_ends_at)}. If nobody disputes it, ${usd(m.amount)} is released from escrow then.`,
      ],
      action: { label: "Review the evidence", href: "/donor" },
      footnote: "You get this because \"A dispute window is about to close\" is on in your settings.",
    });
  }
}

/**
 * About 12 hours before a review window closes, a reminder to its donors. Run
 * by the hourly schedule; each stage is reminded once (window_reminded_at).
 */
export async function remindClosingWindows(now = Date.now()) {
  const due = await all<{ id: number }>(
    `SELECT id FROM milestones WHERE state = 'submitted' AND window_reminded_at IS NULL
     AND window_ends_at > ? AND window_ends_at <= ?`,
    now,
    now + 12 * 60 * 60 * 1000,
  );
  for (const { id } of due) {
    // Claim it first, so overlapping runs don't both send.
    if (!(await run("UPDATE milestones SET window_reminded_at = ? WHERE id = ? AND window_reminded_at IS NULL", now, id)).changes) continue;
    const m = (await stage(id))!;
    for (const d of await donorsOf(m.campaign_id)) {
      if (!(readPrefs(d.notify_prefs).window_closing ?? true)) continue;
      await sendMail({
        to: d.email,
        subject: `Last day to review stage ${stageNumber(m.position)} of ${m.title}`,
        heading: "The review window closes soon",
        paragraphs: [
          `Stage ${stageNumber(m.position)} of ${m.title}, "${m.label}", releases ${usd(m.amount)} from escrow at ${longDate(m.window_ends_at!)} unless someone raises a dispute.`,
          "If you're happy with the evidence, there's nothing to do.",
        ],
        action: { label: "Review the evidence", href: "/donor" },
        footnote: "You get this because \"A dispute window is about to close\" is on in your settings.",
      });
    }
  }
  return due.length;
}

/** A stage was released: tell the creator what's on its way. */
export async function notifyStageReleased(milestoneId: number) {
  const r = await get<{ gross: number; fee: number; net: number; account: string; paid_at: number; position: number; label: string; title: string; owner: string; email: string; notify_prefs: string }>(
    `SELECT po.gross, po.fee, po.net, po.account, po.paid_at, m.position, m.label, c.title, u.name AS owner, u.email, u.notify_prefs
     FROM payouts po JOIN milestones m ON m.id = po.milestone_id JOIN campaigns c ON c.id = m.campaign_id
     JOIN creators cr ON cr.id = c.creator_id JOIN users u ON u.id = cr.owner_user_id WHERE po.milestone_id = ?`,
    milestoneId,
  );
  if (!r || !(readPrefs(r.notify_prefs).payout_landed ?? true)) return;
  await sendMail({
    to: r.email,
    subject: `Stage ${stageNumber(r.position)} of ${r.title} is released`,
    heading: `${usd(r.net)} is on its way`,
    paragraphs: [
      `Donors' review window for "${r.label}" closed, and ${usd(r.gross)} has been released from escrow.`,
      `After the ${usd(r.fee)} platform fee, ${usd(r.net)} goes to ${r.account}, expected by ${longDate(r.paid_at)}.`,
    ],
    action: { label: "See your payouts", href: "/creator/payouts" },
    footnote: "You get this because \"A payout lands in your account\" is on in your settings.",
  });
}

/* ------------------------------------------------------------------ */
/* Refunds                                                             */
/* ------------------------------------------------------------------ */

/** Each donor in a refund batch, with their share of it. */
export async function notifyRefund(batchCode: string | null) {
  if (!batchCode) return;
  const rows = await all<{ name: string; email: string; notify_prefs: string; amount: number; title: string; reason: string }>(
    `SELECT u.name, u.email, u.notify_prefs, SUM(r.amount) AS amount, c.title, b.reason
     FROM refund_batches b JOIN refunds r ON r.batch_id = b.id JOIN pledges p ON p.id = r.pledge_id
     JOIN users u ON u.id = p.user_id JOIN campaigns c ON c.id = b.campaign_id
     WHERE b.code = ? GROUP BY u.id, u.name, u.email, u.notify_prefs, c.title, b.reason`,
    batchCode,
  );
  for (const d of rows) {
    if (!(readPrefs(d.notify_prefs).refund_issued ?? true) || d.amount <= 0) continue;
    await sendMail({
      to: d.email,
      subject: `${usd(d.amount)} is being refunded from ${d.title}`,
      heading: `${usd(d.amount)} is coming back to you`,
      paragraphs: [`${d.reason}: the money still held for ${d.title} goes back to its donors. Your share is ${usd(d.amount)}.`],
      action: { label: "See your donations", href: "/donor/donations" },
      footnote: "You get this because \"A refund is issued to you\" is on in your settings.",
    });
  }
}

/* ------------------------------------------------------------------ */
/* Support                                                             */
/* ------------------------------------------------------------------ */

/** A new contact-form message: every admin hears about it, so none sits unseen. */
export async function notifySupportMessage(messageId: number) {
  const m = await get<{ name: string; email: string; topic: string; message: string }>("SELECT name, email, topic, message FROM contact_messages WHERE id = ?", messageId);
  if (!m) return;
  const admins = await all<{ email: string }>("SELECT email FROM users WHERE role = 'admin' AND suspended_at IS NULL");
  for (const a of admins) {
    await sendMail({
      to: a.email,
      subject: `Support: ${m.topic} from ${m.name}`,
      heading: `${m.name} wrote in about ${m.topic.toLowerCase()}`,
      paragraphs: [m.message.length > 600 ? `${m.message.slice(0, 600)}…` : m.message, `Reply to them at ${m.email}, then mark it handled in the inbox.`],
      action: { label: "Open the inbox", href: "/admin/inbox" },
    });
  }
}

/** Support removed a creator's payout account: tell them how to add the new one. */
export async function notifyPayoutCleared(userId: number) {
  const u = await get<{ name: string; email: string }>("SELECT name, email FROM users WHERE id = ?", userId);
  if (!u) return;
  await sendMail({
    to: u.email,
    subject: "Add your new OneRaise payout account",
    heading: "Your payout account was removed",
    paragraphs: [
      "As you asked, OneRaise support removed the payout account on file. Add the new one in your settings.",
      "Releases stay paused until the new account is added and your identity check is confirmed again.",
    ],
    action: { label: "Add a payout account", href: "/creator/settings" },
    footnote: "If you didn't ask for this, reply to this email or contact support straight away.",
  });
}
