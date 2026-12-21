import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { Inbox } from "@/components/admin/inbox";
import { requireViewer } from "@/server/auth";
import { getAdminCounts } from "@/server/queries/admin";
import { getInbox } from "@/server/queries/admin-tools";

export const metadata: Metadata = { title: "Inbox | OneRaise Admin" };

export default async function AdminInboxPage({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const viewer = await requireViewer("/admin/inbox", ["admin"]);
  const status = (await searchParams).status;
  const filter = status === "handled" || status === "all" ? status : "open";
  const [messages, counts] = await Promise.all([getInbox(filter), getAdminCounts()]);
  return (
    <AdminShell active="inbox" viewer={viewer}>
      <Inbox messages={messages} filter={filter} openCount={counts.inbox} />
    </AdminShell>
  );
}
