import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { AdminOverview, AdminTriageMobile } from "@/components/admin/admin-overview";
import { requireAdmin } from "@/server/auth";
import { getAdminOverview } from "@/server/queries/admin";
import { ADMIN_PERMISSIONS, type AdminPermission } from "@/lib/admin-permissions";

export const metadata: Metadata = { title: "Overview | OneRaise Admin" };

export default async function AdminPage({ searchParams }: { searchParams: Promise<{ denied?: string }> }) {
  const viewer = await requireAdmin("/admin");
  const all = await getAdminOverview();
  // Only the queues, disputes and audit entries this admin's access covers.
  const can = (p: string) => viewer.permissions.includes(p as AdminPermission);
  const data = {
    ...all,
    queues: all.queues.filter((q) => can(q.key)),
    lastActions: can("audit") ? all.lastActions : null,
    triage: {
      banner: can("disputes") ? all.triage.banner : null,
      counts: all.triage.counts.filter((c) => can(c.label.toLowerCase())),
      needsYouFirst: can("disputes") ? all.triage.needsYouFirst : [],
    },
  };
  // Sent here from a section this admin's access doesn't include.
  const { denied: deniedKey } = await searchParams;
  const denied = ADMIN_PERMISSIONS.find((p) => p.key === deniedKey);
  const notice = denied ? `Your admin access doesn't include ${denied.label.toLowerCase()}. An admin who manages admins can add it in Admin → Users.` : null;
  return (
    <AdminShell active="overview" viewer={viewer} mobileContent={<AdminTriageMobile data={data} notice={notice} />}>
      <AdminOverview data={data} notice={notice} />
    </AdminShell>
  );
}
