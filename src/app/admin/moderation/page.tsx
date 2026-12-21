import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { ModerationQueue } from "@/components/admin/moderation-queue";
import { requireAdmin } from "@/server/auth";
import { getModerationQueue } from "@/server/queries/admin";

export const metadata: Metadata = { title: "Moderation | OneRaise Admin" };

export default async function AdminModerationPage() {
  const viewer = await requireAdmin("/admin/moderation", "moderation");
  const { rows, summary } = await getModerationQueue();
  return (
    <AdminShell active="moderation" viewer={viewer}>
      <ModerationQueue rows={rows} summary={summary} />
    </AdminShell>
  );
}
