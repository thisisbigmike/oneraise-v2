import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { DisputesQueue } from "@/components/admin/disputes-queue";
import { requireAdmin } from "@/server/auth";
import { getDisputes } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Disputes | OneRaise Admin" };

export default async function AdminDisputesPage() {
  const viewer = await requireAdmin("/admin/disputes", "disputes");
  const { rows, heldPending } = await getDisputes(viewer);
  return (
    <AdminShell active="disputes" viewer={viewer}>
      <DisputesQueue rows={rows} heldPending={heldPending} />
    </AdminShell>
  );
}
