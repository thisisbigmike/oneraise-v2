import type { ReactNode } from "react";
import { Header } from "@/components/landing/header";
import { Footer } from "@/components/landing/footer";

/** The page around a 404 or an error: site header and footer, one message in between. */
export function StatusPage({ eyebrow, heading, children, actions }: { eyebrow: string; heading: string; children: ReactNode; actions: ReactNode }) {
  return (
    <div style={{ background: "hsl(var(--canvas))", minHeight: "100vh", display: "flex", flexDirection: "column" }}>
      <Header />
      <main style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: "72px 20px" }}>
        <div style={{ maxWidth: 560, display: "flex", flexDirection: "column", gap: 16 }}>
          <span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
            {eyebrow}
          </span>
          <h1 className="font-display" style={{ fontSize: "clamp(34px, 5vw, 52px)", lineHeight: 1.08, letterSpacing: "-0.02em", fontWeight: 600, margin: 0, textWrap: "balance" }}>
            {heading}
          </h1>
          <div style={{ fontSize: 16, lineHeight: 1.6, color: "hsl(var(--muted-foreground))" }}>{children}</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginTop: 8 }}>{actions}</div>
        </div>
      </main>
      <Footer />
    </div>
  );
}
