import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AuditLog } from "@/components/admin/audit-log";
import { requireAdmin } from "@/server/auth";
import { getAuditLog } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Audit log | OneRaise Admin" };

export default async function AdminAuditPage() {
  const viewer = await requireAdmin("/admin/audit", "audit");
  const entries = await getAuditLog();
  return (
    <AdminShell active="audit" viewer={viewer}>
      <AuditLog entries={entries} />
    </AdminShell>
  );
}
