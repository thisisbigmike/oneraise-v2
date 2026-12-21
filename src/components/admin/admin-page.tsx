import type { CSSProperties, ReactNode } from "react";
import dash from "@/styles/dashboard.module.css";

/** The frame of an admin page: eyebrow, title, a summary on the right, then the content. */
export function AdminPage({ eyebrow, title, summary, actions, children }: { eyebrow: string; title: string; summary?: string; actions?: ReactNode; children: ReactNode }) {
  return (
    <div style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
      <div className={dash.page} style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: "8px 24px", flexWrap: "wrap" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
              {eyebrow}
            </div>
            <h2 className="font-display" style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.014em", fontWeight: 600, margin: 0 }}>
              {title}
            </h2>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
            {summary && (
              <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
                {summary}
              </span>
            )}
            {actions}
          </div>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A bordered card, as the other admin tables use. */
export const adminCard: CSSProperties = {
  border: "1px solid hsl(var(--border))",
  borderRadius: "var(--radius-lg)",
  background: "hsl(var(--surface))",
  boxShadow: "var(--shadow-xs)",
  overflowX: "auto",
};

export const adminHeadRow = (columns: string, minWidth: number): CSSProperties => ({
  display: "grid",
  gridTemplateColumns: columns,
  minWidth,
  gap: 14,
  padding: "12px 20px",
  borderBottom: "1px solid hsl(var(--border))",
  background: "hsl(var(--canvas))",
});

export const adminRow = (columns: string, minWidth: number, last: boolean): CSSProperties => ({
  display: "grid",
  gridTemplateColumns: columns,
  minWidth,
  gap: 14,
  padding: "13px 20px",
  borderBottom: last ? undefined : "1px solid hsl(var(--border))",
  alignItems: "center",
});

export function FilterChips({ items }: { items: { label: string; href: string; active: boolean }[] }) {
  return (
    <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
      {items.map((f) => (
        <a key={f.label} href={f.href} className={`ms-badge ${f.active ? "ms-badge--primary" : "ms-badge--outline"}`} aria-current={f.active ? "page" : undefined}>
          {f.label}
        </a>
      ))}
    </div>
  );
}
