import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { RefundsQueue } from "@/components/admin/refunds-queue";
import { requireAdmin } from "@/server/auth";
import { getRefunds } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Refunds | OneRaise Admin" };

export default async function AdminRefundsPage() {
  const viewer = await requireAdmin("/admin/refunds", "refunds");
  const data = await getRefunds();
  return (
    <AdminShell active="refunds" viewer={viewer}>
      <RefundsQueue data={data} />
    </AdminShell>
  );
}
