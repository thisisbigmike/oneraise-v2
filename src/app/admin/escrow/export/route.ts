import { getViewer } from "@/server/auth";
import { available, campaignsWhere, displayStatus, escrowBalance } from "@/server/domain";
import { csv } from "@/lib/csv";

export const dynamic = "force-dynamic";

/** The escrow position of every published campaign that uses it, as CSV. */
export async function GET() {
  const viewer = await getViewer();
  if (viewer?.role !== "admin" || !viewer.twoFactor || !viewer.permissions.includes("escrow")) return new Response("Staff only, with two-factor on and access to this area.", { status: 403 });
  const now = Date.now();
  const rows = (await campaignsWhere("c.status != 'draft' AND c.escrow = 1")).sort((a, b) => escrowBalance(b) - escrowBalance(a));
  const body = [
    ["Campaign", "Creator", "Status", "Currency", "Raised", "Released", "Refunded (paid)", "Refunds queued", "Escrow balance", "Available to release"]
      .map(csv)
      .join(","),
    ...rows.map((c) =>
      [
        c.title,
        c.creator_name,
        displayStatus(c, now),
        c.currency,
        c.raised,
        c.released,
        c.refunded_paid,
        c.refunded_total - c.refunded_paid,
        escrowBalance(c),
        available(c),
      ]
        .map(csv)
        .join(","),
    ),
  ].join("\n");
  return new Response(body, {
    headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="oneraise-escrow-ledger.csv"' },
  });
}
