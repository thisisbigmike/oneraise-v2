import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { ReleasesQueue } from "@/components/admin/releases-queue";
import { requireAdmin } from "@/server/auth";
import { getReleaseQueue } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Releases | OneRaise Admin" };

export default async function AdminReleasesPage() {
  const viewer = await requireAdmin("/admin/releases", "releases");
  const data = await getReleaseQueue();
  return (
    <AdminShell active="releases" viewer={viewer}>
      <ReleasesQueue rows={data.rows} awaitingAmount={data.awaitingAmount} awaitingCount={data.awaitingCount} />
    </AdminShell>
  );
}
