import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { EscrowLedger } from "@/components/admin/escrow-ledger";
import { requireAdmin } from "@/server/auth";
import { getEscrowLedger } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Escrow | OneRaise Admin" };

export default async function AdminEscrowPage() {
  const viewer = await requireAdmin("/admin/escrow", "escrow");
  const data = await getEscrowLedger();
  return (
    <AdminShell active="escrow" viewer={viewer}>
      <EscrowLedger data={data} />
    </AdminShell>
  );
}
