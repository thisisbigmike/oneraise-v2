import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { CampaignsAdmin } from "@/components/admin/campaigns-admin";
import { requireViewer } from "@/server/auth";
import { getAdminCampaigns } from "@/server/queries/admin-tools";

export const metadata: Metadata = { title: "Campaigns | OneRaise Admin" };

export default async function AdminCampaignsPage({ searchParams }: { searchParams: Promise<{ q?: string; status?: string }> }) {
  const viewer = await requireViewer("/admin/campaigns", ["admin"]);
  const params = await searchParams;
  const q = (params.q ?? "").trim();
  const status = params.status ?? "";
  const rows = await getAdminCampaigns(q, status);
  return (
    <AdminShell active="campaigns" viewer={viewer}>
      <CampaignsAdmin rows={rows} q={q} status={status} />
    </AdminShell>
  );
}
