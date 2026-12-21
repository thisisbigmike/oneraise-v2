import type { ReactNode } from "react";
import { PillNav } from "@/components/ui/pill-nav";
import styles from "@/styles/responsive.module.css";

/**
 * The auth flow's constant shell: task on the left, live campaign or
 * security context on the right (desktop only, mobile is a single
 * column). `topBarRight` fills the header's right slot on both sizes.
 */
export function AuthShell({
  topBarRight,
  mobileTopBarRight,
  mobileTopBarCenter,
  children,
  contextPanel,
  mobileContextCard,
}: {
  topBarRight: ReactNode;
  mobileTopBarRight?: ReactNode;
  mobileTopBarCenter?: ReactNode;
  children: ReactNode;
  contextPanel: ReactNode;
  mobileContextCard?: ReactNode;
}) {
  return (
    <div style={{ background: "hsl(var(--canvas))", minHeight: "100vh" }}>
      {/* Desktop */}
      <div className={styles.desktopOnly}>
        {/* Floating, so the context panel's colour runs up behind the bar to the top of the page. */}
        <PillNav end={topBarRight} float />
        {/*
         * `640px 1fr` overflowed between 1024 and 1440: the context panel's own
         * min-content is wider than the leftover `1fr` there. Giving the panel
         * that min-content as its floor makes the task column yield instead, and
         * still resolves to 640 / 800 on the 1440 artboard.
         */}
        <div style={{ display: "grid", gridTemplateColumns: "minmax(0, 640px) minmax(min-content, 1fr)" }}>
          <div
            style={{
              // 78px clears the floating bar (14px offset + 64px bar).
              padding: "calc(78px + 64px) clamp(24px, 6vw, 120px) 64px",
              display: "flex",
              flexDirection: "column",
              gap: 28,
              minWidth: 0,
              minHeight: "100vh",
            }}
          >
            {children}
          </div>
          <div
            style={{
              background: "hsl(var(--secondary))",
              borderLeft: "1px solid hsl(var(--border))",
              padding: "calc(78px + clamp(24px, 4vw, 56px)) clamp(24px, 4vw, 56px) clamp(24px, 4vw, 56px)",
              display: "flex",
              flexDirection: "column",
              minWidth: 0,
            }}
          >
            {contextPanel}
          </div>
        </div>
      </div>

      {/* Mobile */}
      <div className={styles.mobileOnly}>
        {mobileTopBarCenter ? (
          <PillNav size="sm" brand={<span />} center={mobileTopBarCenter} centered />
        ) : (
          <PillNav size="sm" end={mobileTopBarRight} />
        )}
        <div style={{ padding: "24px 20px 32px", display: "flex", flexDirection: "column", gap: 24 }}>
          {mobileContextCard}
          {children}
        </div>
      </div>
    </div>
  );
}
