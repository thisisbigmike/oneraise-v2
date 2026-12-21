"use client";

import { useEffect } from "react";
import { rollbar } from "@/lib/rollbar-client";
import Link from "next/link";
import { StatusPage } from "@/components/marketing/status-page";

/** Anything a page throws lands here, inside the normal site layout. */
export default function Error({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => {
    console.error(error);
    rollbar?.error(error, { digest: error.digest });
  }, [error]);

  return (
    <StatusPage
      eyebrow="Something went wrong"
      heading="This page didn't load"
      actions={
        <>
          <button type="button" className="ms-btn ms-btn--primary ms-btn--lg" onClick={() => retry()}>
            Try again
          </button>
          <Link href="/" className="ms-btn ms-btn--secondary ms-btn--lg">
            Back to home
          </Link>
        </>
      }
    >
      Nothing you were doing has been charged or released. Try again in a moment; if it keeps happening,{" "}
      <Link href="/contact">tell us</Link>
      {error.digest ? (
        <>
          {" "}
          and quote <span className="numeric">{error.digest}</span>
        </>
      ) : null}
      .
    </StatusPage>
  );
}
