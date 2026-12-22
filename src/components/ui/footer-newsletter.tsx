"use client";

import { useActionState } from "react";
import { FooterColumns, MAIN_COLUMNS } from "@/components/ui/footer-column";
import { ActionMessage, SubmitButton } from "@/components/ui/form-status";
import { subscribeToNewsletter } from "@/server/actions/public";
import styles from "./footer-newsletter.module.css";

/**
 * The home page's footer: the site footer with a newsletter sign-up on top. The
 * email field posts to a Server Action and is stored.
 */

const COLUMNS = [
  ...MAIN_COLUMNS,
  {
    title: "Company",
    links: [
      { text: "Contact", href: "/contact" },
      { text: "Report a campaign", href: "/report-campaign" },
      { text: "Privacy", href: "/privacy" },
      { text: "Terms", href: "/terms" },
    ],
  },
];

const SOCIAL = [
  { icon: "instagram", label: "OneRaise on Instagram", href: "https://instagram.com/oneraise" },
  { icon: "twitter", label: "OneRaise on Twitter", href: "https://twitter.com/oneraise" },
  { icon: "linkedin", label: "OneRaise on LinkedIn", href: "https://linkedin.com/company/oneraise" },
  { icon: "youtube", label: "OneRaise on YouTube", href: "https://youtube.com/@oneraise" },
];

const LEGAL = [
  { text: "Terms of use", href: "/terms" },
  { text: "Privacy policy", href: "/privacy" },
  { text: "Cookies", href: "/cookies" },
  { text: "Escrow and refund policy", href: "/escrow-and-refund-policy" },
];

function Newsletter() {
  const [state, action] = useActionState(subscribeToNewsletter, {});

  return (
    <div className={styles.newsletter}>
      <h2 className={`font-display ${styles.title}`}>Watch the money move</h2>
      <div className={styles.body}>
        <p className={styles.text}>
          A short monthly note: which milestones released, which were disputed, and what the escrow ledger looked like
          at the end of the month. No campaign spam.
        </p>
        <form action={action} className={styles.form}>
          <div className={styles.formRow}>
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              name="email"
              type="email"
              required
              autoComplete="email"
              placeholder="you@example.org"
              className={`ms-input ${styles.formField}`}
              style={{ height: "var(--control-h-lg)" }}
            />
            <SubmitButton className="ms-btn ms-btn--primary ms-btn--lg" pendingLabel="Subscribing…">
              Subscribe
            </SubmitButton>
          </div>
          <ActionMessage state={state} />
          <span className={styles.formNote}>
            One email a month. Unsubscribe in a click, we never pass your address to a creator.
          </span>
        </form>
      </div>
    </div>
  );
}

export function FooterNewsletter() {
  return <FooterColumns lead={<Newsletter />} columns={COLUMNS} contact={null} social={SOCIAL} legal={LEGAL} flush />;
}

export default FooterNewsletter;
