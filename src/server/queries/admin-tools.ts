import "server-only";
import { connection } from "next/server";
import { all } from "../db";
import { available, campaignsWhere, displayStatus } from "../domain";
import { ago, dateTime, longDate, usd } from "@/lib/format";
import type { AdminCampaignRow, DecisionOption, EmailLogRow, InboxMessage, NewsletterRow } from "@/lib/view-models";

/** Admin → Inbox: what people sent through the contact form, open first. */
export async function getInbox(filter: "open" | "handled" | "all"): Promise<InboxMessage[]> {
  await connection();
  const now = Date.now();
  const rows = await all<{ id: number; user_id: number | null; name: string; email: string; topic: string; message: string; created_at: number; status: string; handled_at: number | null }>(
    `SELECT id, user_id, name, email, topic, message, created_at, status, handled_at FROM contact_messages
     ${filter === "all" ? "" : "WHERE status = ?"} ORDER BY (status = 'open') DESC, created_at DESC LIMIT 300`,
    ...(filter === "all" ? [] : [filter]),
  );
  return rows.map((m) => ({
    id: m.id,
    name: m.name,
    email: m.email,
    topic: m.topic,
    message: m.message,
    received: dateTime(m.created_at, now),
    status: m.status === "handled" ? "handled" : "open",
    handled: m.handled_at ? ago(m.handled_at, now) : null,
    accountUrl: m.user_id ? `/admin/users?user=${m.user_id}` : null,
  }));
}

function campaignOptions(status: AdminCampaignRow["dbStatus"], held: number, escrow: boolean): DecisionOption[] {
  const takedown: DecisionOption = {
    value: "takedown",
    label: escrow ? "Take down and refund" : "Take down",
    description: held >= 1 ? `Removes it from the site and queues ${usd(held)} back to its donors.` : "Removes it from the site. Nothing is held to refund.",
  };
  if (status === "live") return [{ value: "pause", label: "Pause", description: `Hidden from new donations until resumed.${escrow ? " Escrow stays put." : ""}` }, takedown];
  if (status === "paused") return [{ value: "resume", label: "Resume", description: "Back on the site and open to donations." }, takedown];
  if (status === "draft") return [takedown];
  return [];
}

/** Admin → Campaigns: every campaign, newest first, with search by title, slug or creator. */
export async function getAdminCampaigns(q: string, status: string): Promise<AdminCampaignRow[]> {
  await connection();
  const now = Date.now();
  const where: string[] = [];
  const params: string[] = [];
  if (q) {
    where.push("(c.title ILIKE ? OR c.slug ILIKE ? OR cr.name ILIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  if (["draft", "live", "paused", "refunded", "failed", "taken_down"].includes(status)) {
    where.push("c.status = ?");
    params.push(status);
  }
  const rows = (await campaignsWhere(where.length ? where.join(" AND ") : "1 = 1", ...params)).sort((a, b) => b.created_at - a.created_at);
  const reports = new Map(
    (await all<{ campaign_id: number; n: number }>("SELECT campaign_id, COUNT(*) AS n FROM reports WHERE status = 'open' AND campaign_id IS NOT NULL GROUP BY campaign_id")).map((r) => [r.campaign_id, r.n]),
  );
  return rows.map((c) => {
    const held = available(c);
    const label = displayStatus(c, now);
    return {
      id: c.id,
      slug: c.slug,
      title: c.title,
      creator: c.creator_name,
      status: label[0].toUpperCase() + label.slice(1).replace(/-/g, " "),
      dbStatus: c.status,
      raised: usd(c.raised),
      goal: usd(c.goal),
      held: c.escrow ? usd(held) : "No escrow",
      backers: c.backers,
      started: longDate(c.launched_at ?? c.created_at),
      openReports: reports.get(c.id) ?? 0,
      options: campaignOptions(c.status, held, c.escrow === 1),
    };
  });
}

/** Admin → Newsletter: everyone who signed up for the monthly note. */
export async function getNewsletter(): Promise<{ rows: NewsletterRow[]; subscribed: number; unsubscribed: number }> {
  await connection();
  const rows = await all<{ id: number; email: string; user_id: number | null; created_at: number; unsubscribed_at: number | null }>(
    "SELECT id, email, user_id, created_at, unsubscribed_at FROM newsletter_subscribers ORDER BY (unsubscribed_at IS NULL) DESC, created_at DESC",
  );
  return {
    rows: rows.map((r) => ({
      id: r.id,
      email: r.email,
      accountUrl: r.user_id ? `/admin/users?user=${r.user_id}` : null,
      subscribed: longDate(r.created_at),
      unsubscribed: r.unsubscribed_at ? longDate(r.unsubscribed_at) : null,
    })),
    subscribed: rows.filter((r) => !r.unsubscribed_at).length,
    unsubscribed: rows.filter((r) => r.unsubscribed_at).length,
  };
}

/** Admin → Emails: the latest sends, newest first, optionally for one address. */
export async function getEmailLog(q: string): Promise<EmailLogRow[]> {
  await connection();
  const now = Date.now();
  const rows = await all<{ id: number; at: number; to_email: string; subject: string; status: string; error: string | null }>(
    `SELECT id, at, to_email, subject, status, error FROM email_log ${q ? "WHERE to_email ILIKE ? OR subject ILIKE ?" : ""} ORDER BY at DESC LIMIT 300`,
    ...(q ? [`%${q}%`, `%${q}%`] : []),
  );
  return rows.map((r) => ({ id: r.id, at: dateTime(r.at, now), to: r.to_email, subject: r.subject, status: r.status === "failed" ? "failed" : "sent", error: r.error }));
}
