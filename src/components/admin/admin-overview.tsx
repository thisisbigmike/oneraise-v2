import Link from "next/link";
import Image from "next/image";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import type { AdminOverviewData } from "@/lib/view-models";
import dash from "@/styles/dashboard.module.css";
import { FormError } from "@/components/ui/form-status";

export function AdminOverview({ data, notice }: { data: AdminOverviewData; notice?: string | null }) {
  return (
    <div style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
      <div className={dash.page} style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        {notice && <FormError message={notice} />}
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "8px 24px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
              Platform
            </div>
            <h2 className="font-display" style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.014em", fontWeight: 600, margin: 0 }}>
              Overview
            </h2>
          </div>
          <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
            {data.generatedAt}
          </span>
        </div>

        <div className={dash.stats4}>
          {data.stats.map((s) => (
            <div
              key={s.label}
              style={{
                border: "1px solid hsl(var(--border))",
                borderRadius: "var(--radius-lg)",
                background: "hsl(var(--surface))",
                boxShadow: "var(--shadow-xs)",
                padding: 18,
                display: "flex",
                flexDirection: "column",
                gap: 6,
              }}
            >
              <span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
                {s.label}
              </span>
              <span className="numeric" style={{ fontSize: 26, lineHeight: 1.1, fontWeight: 600, letterSpacing: "-0.01em" }}>
                {s.value}
              </span>
              <span
                className="numeric"
                style={{ fontSize: 13, color: s.destructive ? "hsl(var(--destructive))" : "hsl(var(--muted-foreground))" }}
              >
                {s.meta}
              </span>
            </div>
          ))}
        </div>

        <section style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 16 }}>
            <h3 className="font-display" style={{ fontSize: 24, lineHeight: 1.3, fontWeight: 600, margin: 0 }}>Creator profiles</h3>
            <Link href="/admin/users" style={{ fontSize: 13 }}>Find a creator</Link>
          </div>
          {data.creators.length ? (
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))", gap: 14 }}>
              {data.creators.map((creator) => <article key={creator.creatorId} style={{ overflow: "hidden", border: "1px solid hsl(var(--border))", borderRadius: "var(--radius-lg)", background: "hsl(var(--surface))", boxShadow: "var(--shadow-xs)" }}>
                {creator.coverImageUrl ? <Image src={creator.coverImageUrl} alt="" width={600} height={150} unoptimized style={{ width: "100%", height: 92, objectFit: "cover" }} /> : <div style={{ height: 92, background: "hsl(var(--secondary))" }} />}
                <div style={{ padding: "0 15px 15px" }}>
                  <div style={{ display: "flex", alignItems: "flex-end", gap: 10, marginTop: -22 }}>
                    {creator.profileImageUrl ? <Image src={creator.profileImageUrl} alt="" width={48} height={48} unoptimized style={{ width: 48, height: 48, border: "3px solid hsl(var(--surface))", borderRadius: "50%", objectFit: "cover" }} /> : <Avatar initials={creator.initials} size={48} style={{ border: "3px solid hsl(var(--surface))" }} />}
                    <span className={`ms-badge ms-badge--${creator.verified ? "outline" : "neutral"}`} style={{ marginBottom: 3 }}>{creator.verified ? "Verified" : "Not verified"}</span>
                  </div>
                  <div style={{ marginTop: 10, fontSize: 15, fontWeight: 600 }}>{creator.name}</div>
                  <div style={{ marginTop: 3, color: "hsl(var(--muted-foreground))", fontSize: 12 }}>{creator.location}</div>
                  <p style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden", minHeight: 36, margin: "9px 0 12px", color: "hsl(var(--muted-foreground))", fontSize: 12, lineHeight: 1.5 }}>{creator.bio || "No creator bio added."}</p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <Link href={`/creators/${creator.creatorId}`} target="_blank" className="ms-btn ms-btn--secondary ms-btn--sm" style={{ flex: 1, justifyContent: "center" }}>Public profile</Link>
                    {creator.userId && <Link href={`/admin/users?user=${creator.userId}`} className="ms-btn ms-btn--ghost ms-btn--sm" style={{ flex: 1, justifyContent: "center" }}>Admin record</Link>}
                  </div>
                </div>
              </article>)}
            </div>
          ) : <p style={{ margin: 0, color: "hsl(var(--muted-foreground))", fontSize: 13 }}>No creators yet.</p>}
        </section>

        {data.queues.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <h3 className="font-display" style={{ fontSize: 24, lineHeight: 1.3, letterSpacing: "-0.010em", fontWeight: 600, margin: 0 }}>
            Queues
          </h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(min(168px, 100%), 1fr))", gap: 16 }}>
            {data.queues.map((q) => (
              <Link
                key={q.key}
                href={q.href}
                style={{
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "var(--radius-lg)",
                  background: "hsl(var(--surface))",
                  boxShadow: "var(--shadow-xs)",
                  padding: 18,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  textDecoration: "none",
                  color: "hsl(var(--foreground))",
                }}
              >
                <span style={{ display: "flex", alignItems: "center", gap: 8, color: "hsl(var(--muted-foreground))" }}>
                  <Icon name={q.icon} size={16} style={{ width: 16, height: 16 }} />
                  <span className="eyebrow">{q.label}</span>
                </span>
                <span className="numeric" style={{ fontSize: 30, lineHeight: 1, fontWeight: 600, letterSpacing: "-0.01em" }}>
                  {q.count}
                </span>
                <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                  {q.meta}
                </span>
                <Badge variant={q.badgeVariant}>{q.badge}</Badge>
              </Link>
            ))}
          </div>
        </div>
        )}

        {data.lastActions && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 20 }}>
            <h3 className="font-display" style={{ fontSize: 24, lineHeight: 1.3, letterSpacing: "-0.010em", fontWeight: 600, margin: 0 }}>
              Last actions taken
            </h3>
            <Link href="/admin/audit" style={{ fontSize: 13 }}>
              Full audit log
            </Link>
          </div>
          <div
            style={{
              border: "1px solid hsl(var(--border))",
              borderRadius: "var(--radius-lg)",
              background: "hsl(var(--surface))",
              boxShadow: "var(--shadow-xs)",
              overflowX: "auto",
            }}
          >
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "140px 150px 1fr 130px",
                minWidth: 720,
                gap: 14,
                padding: "12px 20px",
                borderBottom: "1px solid hsl(var(--border))",
                background: "hsl(var(--canvas))",
              }}
            >
              {["Time", "Moderator", "Action", "Amount"].map((h) => (
                <span key={h} style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>
                  {h}
                </span>
              ))}
            </div>
            {data.lastActions.map((row, i, rows) => (
              <div
                key={row.id}
                style={{
                  display: "grid",
                  gridTemplateColumns: "140px 150px 1fr 130px",
                  minWidth: 720,
                  gap: 14,
                  padding: "13px 20px",
                  borderBottom: i === rows.length - 1 ? undefined : "1px solid hsl(var(--border))",
                  alignItems: "center",
                }}
              >
                <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
                  {row.time}
                </span>
                <span style={{ fontSize: 13 }}>{row.moderator}</span>
                <span style={{ fontSize: 13 }}>{row.action}</span>
                <span
                  className="numeric"
                  style={{
                    fontSize: 13,
                    fontWeight: row.amount === "Not available" ? 400 : 600,
                    color: row.amount === "Not available" ? "hsl(var(--muted-foreground))" : undefined,
                  }}
                >
                  {row.amount}
                </span>
              </div>
            ))}
          </div>
        </div>
        )}
      </div>
    </div>
  );
}

export function AdminTriageMobile({ data, notice }: { data: AdminOverviewData; notice?: string | null }) {
  const { triage } = data;
  return (
    <div style={{ flex: 1, overflowY: "auto", padding: "20px 20px 28px", display: "flex", flexDirection: "column", gap: 20 }}>
      {notice && <FormError message={notice} />}
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
          Platform
        </div>
        <h3 className="font-display" style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.014em", fontWeight: 600, margin: 0 }}>
          Triage
        </h3>
      </div>

      {triage.banner && (
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: 12,
            padding: "14px 16px",
            border: "1px solid hsl(var(--destructive))",
            borderRadius: "var(--radius-lg)",
            background: "hsl(var(--surface))",
          }}
        >
          <span style={{ color: "hsl(var(--destructive))", display: "flex", flexShrink: 0 }}>
            <Icon name="alert-triangle" size={16} style={{ width: 16, height: 16 }} />
          </span>
          <div style={{ display: "flex", flexDirection: "column", gap: 1, minWidth: 0 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{triage.banner.title}</span>
            <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
              {triage.banner.meta}
            </span>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
        {triage.counts.map((c) => (
          <div
            key={c.label}
            style={{
              border: "1px solid hsl(var(--border))",
              borderRadius: "var(--radius-lg)",
              background: "hsl(var(--surface))",
              padding: 14,
              display: "flex",
              flexDirection: "column",
              gap: 4,
            }}
          >
            <span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
              {c.label}
            </span>
            <span className="numeric" style={{ fontSize: 24, lineHeight: 1.1, fontWeight: 600 }}>
              {c.value}
            </span>
          </div>
        ))}
      </div>

      <h4 className="font-display" style={{ fontSize: 21, lineHeight: 1.3, letterSpacing: "-0.010em", fontWeight: 600, margin: "4px 0 0" }}>
        Needs you first
      </h4>
      {triage.needsYouFirst.length === 0 ? (
        <p style={{ margin: 0, fontSize: 14, color: "hsl(var(--muted-foreground))" }}>Nothing is at or past its deadline.</p>
      ) : (
        <div
          style={{
            border: "1px solid hsl(var(--border))",
            borderRadius: "var(--radius-lg)",
            background: "hsl(var(--surface))",
            overflow: "hidden",
          }}
        >
          {triage.needsYouFirst.map((item, i) => (
            <div
              key={item.id}
              style={{
                padding: 16,
                borderBottom: i === triage.needsYouFirst.length - 1 ? undefined : "1px solid hsl(var(--border))",
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <span className="numeric" style={{ fontSize: 13, fontWeight: 600 }}>
                  {item.id}
                </span>
                <Badge variant="destructive">{item.badge}</Badge>
              </div>
              <span style={{ fontSize: 14, fontWeight: 500, lineHeight: 1.4 }}>{item.title}</span>
              <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                {item.meta}
              </span>
              <Link
                href={`/admin/disputes/${item.slug}`}
                className="ms-btn ms-btn--primary ms-btn--md"
                style={{ width: "100%", marginTop: 4, textAlign: "center" }}
              >
                Open case
              </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
