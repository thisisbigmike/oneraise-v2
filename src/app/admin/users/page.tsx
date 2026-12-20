import type { Metadata } from "next";
import { AdminShell } from "@/components/admin/admin-shell";
import { UserLookup } from "@/components/admin/user-lookup";
import { requireViewer } from "@/server/auth";
import { getUserProfile, searchUsers } from "@/server/queries/admin";
import type { UserRoleFilter } from "@/lib/view-models";

export const metadata: Metadata = { title: "Users | OneRaise Admin" };

const ROLES: UserRoleFilter[] = ["admin", "creator", "donor"];

export default async function AdminUsersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; role?: string; user?: string }>;
}) {
  const viewer = await requireViewer("/admin/users", ["admin"]);
  const params = await searchParams;
  const query = (params.q ?? "").trim();
  const role = ROLES.find((r) => r === params.role) ?? "all";
  const list = await searchUsers(query, role);
  const picked = Number(params.user) || undefined;
  // A search that finds exactly one account opens it straight away.
  const chosen = picked ?? (query && list.results.length === 1 ? list.results[0].id : undefined);
  const profile = chosen ? await getUserProfile(chosen) : null;
  return (
    <AdminShell active="users" viewer={viewer}>
      <UserLookup
        query={query}
        role={role}
        list={list}
        profile={profile}
        backToResults={picked !== undefined}
        viewerId={viewer.id}
        canManageAdmins={viewer.managesAdmins}
      />
    </AdminShell>
  );
}
