import type { Metadata } from "next";
import Link from "next/link";
import { StatusPage } from "@/components/marketing/status-page";

export const metadata: Metadata = { title: "Page not found | OneRaise" };

export default function NotFound() {
  return (
    <StatusPage
      eyebrow="404"
      heading="We couldn't find that page"
      actions={
        <>
          <Link href="/discover" className="ms-btn ms-btn--primary ms-btn--lg">
            Explore campaigns
          </Link>
          <Link href="/" className="ms-btn ms-btn--secondary ms-btn--lg">
            Back to home
          </Link>
        </>
      }
    >
      The link may be old, or the campaign may have ended or been taken down. Money already in escrow for a removed campaign is
      refunded to its donors.
    </StatusPage>
  );
}
