import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { AdminPage, adminCard, adminHeadRow, adminRow } from "@/components/admin/admin-page";
import type { EmailLogRow } from "@/lib/view-models";

const COLUMNS = "150px 220px 1fr 100px";
const TABLE_MIN = 780;

export function EmailLog({ rows, q }: { rows: EmailLogRow[]; q: string }) {
  const failed = rows.filter((r) => r.status === "failed").length;
  return (
    <AdminPage eyebrow="Platform" title="Emails" summary={`Latest ${rows.length}${failed ? ` · ${failed} failed` : ""}`}>
      <form action="/admin/emails" style={{ position: "relative", maxWidth: 460 }}>
        <input type="search" name="q" defaultValue={q} className="ms-input" placeholder="Address or subject" aria-label="Search sent emails" style={{ paddingLeft: 38 }} />
        <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "hsl(var(--muted-foreground))", display: "flex" }}>
          <Icon name="search" size={16} style={{ width: 16, height: 16 }} />
        </span>
      </form>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "hsl(var(--muted-foreground))", maxWidth: "70ch" }}>
        Every email OneRaise asked Resend to send from production. &ldquo;Sent&rdquo; means Resend accepted it; whether it reached the inbox is in
        Resend&apos;s dashboard. Failures are also reported to Rollbar.
      </p>
      <div style={adminCard}>
        <div style={adminHeadRow(COLUMNS, TABLE_MIN)}>
          {["When", "To", "Subject", "Status"].map((h) => (
            <span key={h} style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>
              {h}
            </span>
          ))}
        </div>
        {rows.length === 0 && <div style={{ padding: "32px 20px", textAlign: "center", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>No emails {q ? "match" : "sent yet"}.</div>}
        {rows.map((r, i) => (
          <div key={r.id} style={adminRow(COLUMNS, TABLE_MIN, i === rows.length - 1)}>
            <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{r.at}</span>
            <span style={{ fontSize: 13, overflowWrap: "anywhere" }}>{r.to}</span>
            <span style={{ fontSize: 13, display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
              {r.subject}
              {r.error && <span style={{ fontSize: 12, color: "hsl(var(--destructive))", overflowWrap: "anywhere" }}>{r.error}</span>}
            </span>
            <Badge variant={r.status === "failed" ? "destructive" : "outline"}>{r.status === "failed" ? "Failed" : "Sent"}</Badge>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}
