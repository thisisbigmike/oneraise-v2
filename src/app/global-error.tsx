"use client";

import { useEffect } from "react";
import { rollbar } from "@/lib/rollbar-client";

/**
 * When the root layout itself fails. It replaces the whole document, so it
 * can't rely on the site's stylesheet: everything here is inline.
 */
export default function GlobalError({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    rollbar?.error(error, { digest: error.digest });
  }, [error]);

  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", background: "#F7F5EF", color: "#1C1917", fontFamily: "system-ui, sans-serif", padding: 20 }}>
        <title>Something went wrong | OneRaise</title>
        <div style={{ maxWidth: 480, display: "flex", flexDirection: "column", gap: 14 }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- a plain file, with nothing left to fail */}
          <img
            src="/brand/logo-on-cream.png"
            alt="OneRaise"
            width={158}
            height={48}
            style={{ marginLeft: -9, color: "#166534", fontSize: 20, fontWeight: 700 }}
          />
          <h1 style={{ fontFamily: "Georgia, serif", fontSize: 36, lineHeight: 1.1, margin: 0 }}>The site didn&apos;t load</h1>
          <p style={{ margin: 0, fontSize: 16, lineHeight: 1.6, color: "#57534E" }}>
            Nothing you were doing has been charged or released. Try again in a moment.
            {error.digest ? ` If it keeps happening, quote ${error.digest} when you contact us.` : ""}
          </p>
          <button
            type="button"
            onClick={() => retry()}
            style={{ alignSelf: "flex-start", marginTop: 6, padding: "12px 22px", borderRadius: 999, border: 0, background: "#166534", color: "#F7F5EF", fontSize: 15, fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
