"use client";

import { useState } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { FormSuccess } from "@/components/ui/form-status";
import { DecisionPanel } from "@/components/admin/decision-panel";
import { AdminPage, FilterChips, adminCard, adminHeadRow, adminRow } from "@/components/admin/admin-page";
import { decideCampaign } from "@/server/actions/admin";
import type { AdminCampaignRow } from "@/lib/view-models";
import dash from "@/styles/dashboard.module.css";

const COLUMNS = "1fr 170px 110px 110px 110px 80px 120px";
const TABLE_MIN = 940;

const STATUSES = [
  ["All", ""],
  ["Live", "live"],
  ["Paused", "paused"],
  ["Drafts", "draft"],
  ["Taken down", "taken_down"],
  ["Refunded", "refunded"],
  ["Failed", "failed"],
] as const;

export function CampaignsAdmin({ rows, q, status }: { rows: AdminCampaignRow[]; q: string; status: string }) {
  const [selectedId, setSelectedId] = useState(rows[0]?.id ?? null);
  const [notice, setNotice] = useState<string | null>(null);
  const selected = rows.find((c) => c.id === selectedId) ?? rows[0] ?? null;
  const href = (s: string) => `/admin/campaigns?${new URLSearchParams({ ...(q && { q }), ...(s && { status: s }) })}`;

  return (
    <AdminPage eyebrow="Platform" title="Campaigns" summary={`${rows.length} shown`}>
      <form action="/admin/campaigns" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        {status && <input type="hidden" name="status" value={status} />}
        <div style={{ position: "relative", flex: "1 1 280px", maxWidth: 460 }}>
          <input type="search" name="q" defaultValue={q} className="ms-input" placeholder="Title, link or creator" aria-label="Search campaigns" style={{ paddingLeft: 38 }} />
          <span style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", pointerEvents: "none", color: "hsl(var(--muted-foreground))", display: "flex" }}>
            <Icon name="search" size={16} style={{ width: 16, height: 16 }} />
          </span>
        </div>
        <FilterChips items={STATUSES.map(([label, value]) => ({ label, href: href(value), active: status === value }))} />
      </form>

      {notice && <FormSuccess message={notice} />}

      <div style={adminCard}>
        <div style={adminHeadRow(COLUMNS, TABLE_MIN)}>
          {["Campaign", "Creator", "Raised", "Goal", "Held", "Reports", "Status"].map((h) => (
            <span key={h} style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>
              {h}
            </span>
          ))}
        </div>
        {rows.length === 0 && <div style={{ padding: "32px 20px", textAlign: "center", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>No campaigns match.</div>}
        {rows.map((c, i) => {
          const active = c.id === selected?.id;
          return (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedId(c.id)}
              aria-pressed={active}
              style={{ ...adminRow(COLUMNS, TABLE_MIN, i === rows.length - 1), width: "100%", border: "none", textAlign: "left", cursor: "pointer", fontFamily: "inherit", background: active ? "hsl(var(--secondary))" : "transparent" }}
            >
              <span style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ fontSize: 13, fontWeight: 500, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.title}</span>
                <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
                  {c.backers} backers · since {c.started}
                </span>
              </span>
              <span style={{ fontSize: 13, color: "hsl(var(--muted-foreground))", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.creator}</span>
              <span className="numeric" style={{ fontSize: 13, fontWeight: 600 }}>{c.raised}</span>
              <span className="numeric" style={{ fontSize: 13 }}>{c.goal}</span>
              <span className="numeric" style={{ fontSize: 13 }}>{c.held}</span>
              <span className="numeric" style={{ fontSize: 13, fontWeight: c.openReports ? 600 : 400, color: c.openReports ? "hsl(var(--destructive))" : undefined }}>{c.openReports}</span>
              <Badge variant={c.dbStatus === "live" ? "primary" : c.dbStatus === "taken_down" || c.dbStatus === "failed" ? "destructive" : "neutral"}>{c.status}</Badge>
            </button>
          );
        })}
      </div>

      {selected && (
        <div className={dash.split}>
          <div style={{ ...adminCard, overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid hsl(var(--border))", display: "flex", alignItems: "center", gap: 12 }}>
              <h3 className="font-display" style={{ fontSize: 19, lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.010em", margin: 0, flex: 1 }}>
                {selected.title}
              </h3>
              <Link href={`/campaigns/${selected.slug}`} target="_blank" style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 13, color: "hsl(var(--primary))" }}>
                Open campaign
                <Icon name="external-link" size={14} style={{ width: 14, height: 14 }} />
              </Link>
            </div>
            <div style={{ padding: 20, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 16 }}>
              {[
                ["Creator", selected.creator],
                ["Status", selected.status],
                ["Raised", `${selected.raised} of ${selected.goal}`],
                ["Held in escrow", selected.held],
                ["Backers", String(selected.backers)],
                ["Open reports", String(selected.openReports)],
              ].map(([label, value]) => (
                <div key={label} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>{label}</span>
                  <span className="numeric" style={{ fontSize: 15, fontWeight: 600 }}>{value}</span>
                </div>
              ))}
            </div>
          </div>
          {selected.options.length > 0 ? (
            <DecisionPanel
              key={selected.id}
              title="Action"
              options={selected.options}
              action={decideCampaign}
              hidden={{ campaign: selected.id }}
              destructiveValues={["takedown"]}
              reasonLabel="Reason for the audit log"
              reasonPlaceholder="e.g. Creator asked to pause while they replace a supplier."
              onRecorded={setNotice}
              footNote="Every action is recorded in the audit log with your reason."
              confirmFootNote="Recorded in the audit log. Donors of a taken-down campaign are emailed about their refund."
            />
          ) : (
            <div style={{ ...adminCard, padding: 20, fontSize: 14, color: "hsl(var(--muted-foreground))" }}>
              This campaign has ended ({selected.status.toLowerCase()}); there&apos;s nothing left to pause or take down.
            </div>
          )}
        </div>
      )}
    </AdminPage>
  );
}
