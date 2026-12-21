import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { NewsletterAdmin } from "@/components/admin/newsletter-admin";
import { requireAdmin } from "@/server/auth";
import { getNewsletter } from "@/server/queries/admin-tools";

export const metadata: Metadata = { title: "Newsletter | OneRaise Admin" };

export default async function AdminNewsletterPage() {
  const viewer = await requireAdmin("/admin/newsletter", "newsletter");
  const data = await getNewsletter();
  return (
    <AdminShell active="newsletter" viewer={viewer}>
      <NewsletterAdmin {...data} />
    </AdminShell>
  );
}
