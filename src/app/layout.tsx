import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Analytics } from "@vercel/analytics/next";
import { MoneyProvider } from "@/components/money-context";
import { ViewerProvider } from "@/components/viewer-context";
import { getViewer } from "@/server/auth";
import { visitorMoney } from "@/server/money";
import "./globals.css";

const DESCRIPTION =
  "Donors fund a project in stages. The money sits in escrow and releases one milestone at a time, after the creator shows that stage is done.";

// The shared-link card: opengraph-image.tsx draws the image, this is its text.
// Without metadataBase, Next builds image URLs from the Vercel production URL.
export const metadata: Metadata = {
  title: "OneRaise | Milestone crowdfunding",
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "OneRaise",
    title: "OneRaise | Milestone crowdfunding",
    description: DESCRIPTION,
  },
  twitter: { card: "summary_large_image" },
};

// Reading the session cookie here renders every route per request: the whole
// site reflects the live database and whoever is signed in.
export default async function RootLayout({ children }: { children: ReactNode }) {
  const [viewer, money] = await Promise.all([getViewer(), visitorMoney()]);
  return (
    <html lang="en">
      <body>
        <ViewerProvider viewer={viewer}>
          <MoneyProvider money={money}>{children}</MoneyProvider>
        </ViewerProvider>
        {/* Vercel Web Analytics: page views only, no cookies. */}
        <Analytics />
      </body>
    </html>
  );
}
