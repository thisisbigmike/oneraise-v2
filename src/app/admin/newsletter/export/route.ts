import { all } from "@/server/db";
import { getViewer } from "@/server/auth";

export const dynamic = "force-dynamic";

const csv = (v: string | number | null) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** Subscribed addresses only, for importing into an email tool. */
export async function GET() {
  const viewer = await getViewer();
  if (viewer?.role !== "admin" || !viewer.twoFactor || !viewer.permissions.includes("newsletter")) return new Response("Staff only, with two-factor on and access to this area.", { status: 403 });
  const rows = await all<{ email: string; created_at: number }>(
    "SELECT email, created_at FROM newsletter_subscribers WHERE unsubscribed_at IS NULL ORDER BY created_at",
  );
  const body = [["Email", "Subscribed (UTC)"].map(csv).join(","), ...rows.map((r) => [r.email, new Date(r.created_at).toISOString()].map(csv).join(","))].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="oneraise-newsletter.csv"' },
  });
}
