import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { EmailLog } from "@/components/admin/email-log";
import { requireViewer } from "@/server/auth";
import { getEmailLog } from "@/server/queries/admin-tools";

export const metadata: Metadata = { title: "Emails | OneRaise Admin" };

export default async function AdminEmailsPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const viewer = await requireViewer("/admin/emails", ["admin"]);
  const q = ((await searchParams).q ?? "").trim();
  const rows = await getEmailLog(q);
  return (
    <AdminShell active="emails" viewer={viewer}>
      <EmailLog rows={rows} q={q} />
    </AdminShell>
  );
}
