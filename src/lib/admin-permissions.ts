/**
 * What an admin can see and do. An admin who manages admins has everything;
 * anyone else has exactly the areas granted when they were made an admin
 * (Admin → Users). The sidebar, every admin page, action and export check
 * these, so a missing permission hides a section and refuses its actions.
 */

export const ADMIN_PERMISSIONS = [
  { key: "disputes", label: "Disputes", description: "Rule on disputed stages: release or refund." },
  { key: "releases", label: "Releases", description: "Release or hold stages once their review window closes." },
  { key: "identity", label: "Identity checks", description: "Open creators' identity documents; verify or reject them." },
  { key: "refunds", label: "Refunds", description: "Run refund batches and resolve failed refunds." },
  { key: "moderation", label: "Moderation", description: "Act on reported campaigns." },
  { key: "campaigns", label: "Campaigns", description: "Pause, resume or take down any campaign." },
  { key: "users", label: "Users", description: "Look up accounts; reset passwords and two-factor, unlock, suspend, export data, remove payout accounts." },
  { key: "inbox", label: "Support inbox", description: "Read and handle contact-form messages." },
  { key: "newsletter", label: "Newsletter", description: "See and export newsletter subscribers." },
  { key: "escrow", label: "Escrow ledger", description: "See every campaign's escrow position and export it." },
  { key: "emails", label: "Email log", description: "See every email the site sent and any failures." },
  { key: "audit", label: "Audit log", description: "See and export the record of every admin decision." },
] as const;

export type AdminPermission = (typeof ADMIN_PERMISSIONS)[number]["key"];

export const ALL_PERMISSIONS: AdminPermission[] = ADMIN_PERMISSIONS.map((p) => p.key);

export const PERMISSION_PRESETS: { name: string; permissions: AdminPermission[] }[] = [
  { name: "Full access", permissions: ALL_PERMISSIONS },
  { name: "Support", permissions: ["users", "inbox", "emails"] },
  { name: "Trust & safety", permissions: ["disputes", "identity", "moderation", "campaigns", "users", "inbox", "audit"] },
  { name: "Finance", permissions: ["releases", "refunds", "escrow", "audit"] },
];

/** Stored as a JSON array; anything unrecognised is dropped. */
export function parsePermissions(raw: string | null | undefined): AdminPermission[] | null {
  if (raw == null) return null;
  try {
    const list = JSON.parse(raw);
    return Array.isArray(list) ? ALL_PERMISSIONS.filter((p) => list.includes(p)) : [];
  } catch {
    return [];
  }
}

/** The preset a set of permissions matches, or "Custom". */
export function presetName(permissions: AdminPermission[]): string {
  const match = PERMISSION_PRESETS.find((p) => p.permissions.length === permissions.length && p.permissions.every((k) => permissions.includes(k)));
  return match?.name ?? "Custom";
}
