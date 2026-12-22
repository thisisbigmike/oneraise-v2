import type { ReactNode } from "react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { PillNav } from "@/components/ui/pill-nav";
import { Avatar } from "@/components/ui/avatar";
import {
  SidebarNav,
  type SidebarItem,
} from "@/components/dashboard/sidebar-nav";
import { getAdminCounts } from "@/server/queries/admin";
import type { AdminCounts, Viewer } from "@/lib/view-models";
import type { AdminPermission } from "@/lib/admin-permissions";
import { Only } from "@/components/ui/only";
import styles from "@/styles/responsive.module.css";
import dash from "@/styles/dashboard.module.css";

export type AdminActive =
  | "overview"
  | "disputes"
  | "releases"
  | "identity"
  | "refunds"
  | "moderation"
  | "inbox"
  | "escrow"
  | "campaigns"
  | "users"
  | "newsletter"
  | "emails"
  | "audit";

const badge = (n: number) => (n > 0 ? String(n) : undefined);

/** The permission each admin section needs (src/lib/admin-permissions.ts). */
const SECTION_PERMISSION: Record<string, AdminPermission> = {
  "/admin/disputes": "disputes",
  "/admin/releases": "releases",
  "/admin/identity": "identity",
  "/admin/refunds": "refunds",
  "/admin/moderation": "moderation",
  "/admin/inbox": "inbox",
  "/admin/escrow": "escrow",
  "/admin/campaigns": "campaigns",
  "/admin/users": "users",
  "/admin/newsletter": "newsletter",
  "/admin/emails": "emails",
  "/admin/audit": "audit",
};

function adminGroups(
  active: AdminActive,
  counts: AdminCounts,
  ownsCreator: boolean,
  permissions: AdminPermission[],
): { label?: string; items: SidebarItem[] }[] {
  const groups: { label?: string; items: SidebarItem[] }[] = [
    {
      items: [
        {
          icon: "trending-up",
          label: "Overview",
          href: "/admin",
          active: active === "overview",
        },
      ],
    },
    {
      label: "Queues",
      items: [
        {
          icon: "message-circle",
          label: "Disputes",
          href: "/admin/disputes",
          active: active === "disputes",
          badge: badge(counts.disputes),
          badgeVariant: "destructive",
        },
        {
          icon: "check",
          label: "Releases",
          href: "/admin/releases",
          active: active === "releases",
          badge: badge(counts.releases),
          badgeVariant: "neutral",
        },
        {
          icon: "shield-check",
          label: "Identity",
          href: "/admin/identity",
          active: active === "identity",
          badge: badge(counts.identity),
          badgeVariant: "neutral",
        },
        {
          icon: "circle-dollar-sign",
          label: "Refunds",
          href: "/admin/refunds",
          active: active === "refunds",
          badge: badge(counts.refunds),
          badgeVariant: "neutral",
        },
        {
          icon: "alert-triangle",
          label: "Moderation",
          href: "/admin/moderation",
          active: active === "moderation",
          badge: badge(counts.moderation),
          badgeVariant: "neutral",
        },
        {
          icon: "mail",
          label: "Inbox",
          href: "/admin/inbox",
          active: active === "inbox",
          badge: badge(counts.inbox),
          badgeVariant: "neutral",
        },
      ],
    },
    {
      label: "Platform",
      items: [
        {
          icon: "lock",
          label: "Escrow",
          href: "/admin/escrow",
          active: active === "escrow",
        },
        {
          icon: "sprout",
          label: "Campaigns",
          href: "/admin/campaigns",
          active: active === "campaigns",
        },
        {
          icon: "users",
          label: "Users",
          href: "/admin/users",
          active: active === "users",
        },
        {
          icon: "bell",
          label: "Newsletter",
          href: "/admin/newsletter",
          active: active === "newsletter",
        },
        {
          icon: "arrow-up-right",
          label: "Emails",
          href: "/admin/emails",
          active: active === "emails",
        },
        {
          icon: "file-text",
          label: "Audit log",
          href: "/admin/audit",
          active: active === "audit",
        },
      ],
    },
  ];
  // Only the sections this admin may use; a group left empty disappears.
  for (const group of groups) group.items = group.items.filter((item) => !SECTION_PERMISSION[item.href] || permissions.includes(SECTION_PERMISSION[item.href]));
  const visible = groups.filter((group) => group.items.length > 0);
  groups.length = 0;
  groups.push(...visible);
  // The creator/admin switch: an admin who also runs a campaign.
  if (ownsCreator) {
    groups.push({ label: "Your campaigns", items: [{ icon: "arrow-right", label: "Creator dashboard", href: "/creator", active: false }] });
  }
  return groups;
}

function MobileTopBar({ initials }: { initials: string }) {
  return (
    <PillNav
      size="sm"
      className={styles.mobileOnly}
      brandSuffix={<Badge variant="neutral">Admin</Badge>}
      end={<Avatar initials={initials} size={32} fontSize={12} />}
    />
  );
}

/** Below 1024 the sidebar is gone and thirteen destinations will not fit a
 *  bottom tab bar, so they become one sideways-scrolling row of pills. */
function MobileSectionNav({ groups }: { groups: { label?: string; items: SidebarItem[] }[] }) {
  return (
    <div className={styles.mobileOnly}>
      <nav aria-label="Admin sections" className={dash.chipNav}>
        {groups
          .flatMap((group) => group.items)
          .map((item) => (
            <Link
              key={item.label}
              href={item.href}
              className={dash.chip}
              aria-current={item.active ? "page" : undefined}
            >
              {item.label}
              {item.badge && (
                <span className={`ms-badge ms-badge--${item.badgeVariant ?? "neutral"} numeric`}>
                  {item.badge}
                </span>
              )}
            </Link>
          ))}
      </nav>
    </div>
  );
}

/** Shared admin shell: 248px desktop sidebar with live queue counts; below
 *  1024 a top bar and section pills over the same page body, which narrows
 *  to a phone. Overview and a case pass a purpose-built phone screen
 *  (Triage, the case summary) as `mobileContent` instead. Pages gate access
 *  themselves before loading data. */
export async function AdminShell({
  active,
  viewer,
  children,
  mobileContent,
  mobileTopBar,
}: {
  active: AdminActive;
  viewer: Viewer;
  children: ReactNode;
  mobileContent?: ReactNode;
  mobileTopBar?: ReactNode;
}) {
  const counts = await getAdminCounts();
  const groups = adminGroups(active, counts, viewer.creatorId != null, viewer.permissions);
  return (
    <div style={{ background: "hsl(var(--canvas))" }}>
      <div style={{ display: "flex", minHeight: "100vh" }}>
        <div className={styles.desktopOnly} style={{ flexShrink: 0 }}>
          <SidebarNav
            groups={groups}
            accountInitials={viewer.initials}
            accountName={viewer.name}
            accountRole={viewer.roleLabel}
            brandBadge={<Badge variant="neutral">Admin</Badge>}
          />
        </div>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            flexDirection: "column",
          }}
        >
          {mobileTopBar ? (
            <div className={styles.mobileOnly}>{mobileTopBar}</div>
          ) : (
            <>
              <MobileTopBar initials={viewer.initials} />
              <MobileSectionNav groups={groups} />
            </>
          )}
          {mobileContent ? (
            <>
              <Only layout="desktop">{children}</Only>
              <Only layout="mobile">{mobileContent}</Only>
            </>
          ) : (
            children
          )}
        </div>
      </div>
    </div>
  );
}
