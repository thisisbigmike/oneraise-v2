import { Badge } from "@/components/ui/badge";
import { SubmitButton } from "@/components/ui/form-status";
import { AdminPage, adminCard, adminHeadRow, adminRow } from "@/components/admin/admin-page";
import { setNewsletterSubscription } from "@/server/actions/admin";
import type { NewsletterRow } from "@/lib/view-models";

const COLUMNS = "1fr 150px 150px 130px";
const TABLE_MIN = 700;

export function NewsletterAdmin({ rows, subscribed, unsubscribed }: { rows: NewsletterRow[]; subscribed: number; unsubscribed: number }) {
  return (
    <AdminPage
      eyebrow="Platform"
      title="Newsletter"
      summary={`${subscribed} subscribed · ${unsubscribed} unsubscribed`}
      actions={
        <a href="/admin/newsletter/export" className="ms-btn ms-btn--secondary ms-btn--md">
          Export CSV
        </a>
      }
    >
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "hsl(var(--muted-foreground))", maxWidth: "70ch" }}>
        People who signed up for the monthly escrow note in the site footer. The export lists subscribed addresses only, for your email tool.
        Remove anyone who asks to unsubscribe.
      </p>
      <div style={adminCard}>
        <div style={adminHeadRow(COLUMNS, TABLE_MIN)}>
          {["Email", "Signed up", "Status", ""].map((h) => (
            <span key={h} style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>
              {h}
            </span>
          ))}
        </div>
        {rows.length === 0 && <div style={{ padding: "32px 20px", textAlign: "center", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>No sign-ups yet.</div>}
        {rows.map((r, i) => (
          <div key={r.id} style={adminRow(COLUMNS, TABLE_MIN, i === rows.length - 1)}>
            <span style={{ fontSize: 13, overflowWrap: "anywhere" }}>
              {r.email}
              {r.accountUrl && (
                <a href={r.accountUrl} style={{ marginLeft: 8, fontSize: 12 }}>
                  account
                </a>
              )}
            </span>
            <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{r.subscribed}</span>
            <Badge variant={r.unsubscribed ? "neutral" : "primary"}>{r.unsubscribed ? `Left ${r.unsubscribed}` : "Subscribed"}</Badge>
            <form action={setNewsletterSubscription}>
              <input type="hidden" name="subscriber" value={r.id} />
              <input type="hidden" name="subscribed" value={r.unsubscribed ? "1" : "0"} />
              <SubmitButton className="ms-btn ms-btn--ghost ms-btn--sm" pendingLabel="Saving…">
                {r.unsubscribed ? "Resubscribe" : "Unsubscribe"}
              </SubmitButton>
            </form>
          </div>
        ))}
      </div>
    </AdminPage>
  );
}
