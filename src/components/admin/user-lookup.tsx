"use client";

import { useActionState } from "react";
import Link from "next/link";
import Image from "next/image";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Avatar } from "@/components/ui/avatar";
import { StatusBadge } from "@/components/ui/status-badge";
import { ActionMessage, FieldError, SubmitButton } from "@/components/ui/form-status";
import { clearPayoutAccount, removePhoto, resetTwoFactor, sendResetFor, setAdmin, setAdminAccess, setSuspended, unlockSignIn } from "@/server/actions/admin";
import { AdminAccessPanel, GrantAdminForm } from "./admin-access";
import type { UserProfileData, UserRoleFilter, UserSearchData } from "@/lib/view-models";
import dash from "@/styles/dashboard.module.css";
import styles from "./user-lookup.module.css";

const ROLE_FILTERS: { key: UserRoleFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "admin", label: "Admins" },
  { key: "creator", label: "Creators" },
  { key: "donor", label: "Donors" },
];

/** `/admin/users` with this search, leaving out what is empty or the default. */
function usersHref({ q, role, user }: { q?: string; role?: UserRoleFilter; user?: number }) {
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  if (role && role !== "all") params.set("role", role);
  if (user) params.set("user", String(user));
  const search = params.toString();
  return search ? `/admin/users?${search}` : "/admin/users";
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        border: "1px solid hsl(var(--border))",
        borderRadius: "var(--radius-lg)",
        background: "hsl(var(--surface))",
        boxShadow: "var(--shadow-xs)",
        overflow: "hidden",
      }}
    >
      <div style={{ padding: "16px 20px", borderBottom: "1px solid hsl(var(--border))" }}>
        <h3 className="font-display" style={{ fontSize: 19, lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.010em", margin: 0 }}>
          {title}
        </h3>
      </div>
      <div style={{ overflowX: "auto" }}>{children}</div>
    </div>
  );
}

function Actions({ profile, isSelf, canManageAdmins }: { profile: UserProfileData; isSelf: boolean; canManageAdmins: boolean }) {
  const [resetState, reset] = useActionState(sendResetFor, {});
  const [twoFactorState, clearTwoFactor] = useActionState(resetTwoFactor, {});
  const [suspendState, suspend] = useActionState(setSuspended, {});
  const [adminState, toggleAdmin] = useActionState(setAdmin, {});
  const [accessState, saveAccess] = useActionState(setAdminAccess, {});
  const [unlockState, unlock] = useActionState(unlockSignIn, {});
  const [payoutState, clearPayout] = useActionState(clearPayoutAccount, {});
  const [photoState, clearPhoto] = useActionState(removePhoto, {});
  const last = [resetState, twoFactorState, suspendState, adminState, accessState, unlockState, payoutState, photoState].find((s) => s.ok || s.error);
  const isAdmin = profile.role === "Admin";
  // The server refuses these too; this only stops offering them.
  const otherAdmin = isAdmin && !canManageAdmins;
  const locked = isSelf || otherAdmin;

  return (
    <Panel title="Actions">
      <div style={{ padding: "16px 20px", display: "flex", flexDirection: "column", gap: 10 }}>
        {isSelf && (
          <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>This is your own account, change it from your own settings.</span>
        )}
        {otherAdmin && (
          <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>Only an admin who manages admins can change another admin&apos;s account.</span>
        )}
        <form action={reset}>
          <input type="hidden" name="user" value={profile.id} />
          <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={locked} pendingLabel="Sending…">
            Send password reset
          </SubmitButton>
        </form>
        <form action={clearTwoFactor}>
          <input type="hidden" name="user" value={profile.id} />
          <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={locked} pendingLabel="Resetting…">
            Reset two-factor
          </SubmitButton>
        </form>
        <a href={`/admin/users/${profile.id}/export`} className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }}>
          Export their data
        </a>
        {profile.photoUrl && (
          <form action={clearPhoto}>
            <input type="hidden" name="user" value={profile.id} />
            <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={locked} pendingLabel="Removing…">
              Remove profile picture
            </SubmitButton>
          </form>
        )}
        {profile.lockedUntil && (
          <form action={unlock} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <input type="hidden" name="user" value={profile.id} />
            <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={locked} pendingLabel="Unlocking…">
              Unlock sign-in
            </SubmitButton>
            <span style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>Locked after failed passwords until {profile.lockedUntil}.</span>
          </form>
        )}
        {profile.creatorProfile?.payoutAccount && !payoutState.ok && (
          <form action={clearPayout} style={{ display: "flex", flexDirection: "column", gap: 6, padding: 12, borderRadius: 10, background: "hsl(var(--canvas))" }}>
            <input type="hidden" name="user" value={profile.id} />
            <span style={{ fontSize: 13, fontWeight: 500 }}>Payout account</span>
            <span className="numeric" style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{profile.creatorProfile.payoutAccount}</span>
            <label htmlFor="payout-reason" style={{ fontSize: 12, fontWeight: 500 }}>
              Why, and how you confirmed it&apos;s them
            </label>
            <textarea
              id="payout-reason"
              name="reason"
              rows={2}
              className="ms-input"
              placeholder="e.g. Asked by email from their account address; new bank after a branch closure."
              aria-invalid={payoutState.fieldErrors?.reason ? true : undefined}
              style={{ height: "auto", padding: "8px 10px", fontSize: 13 }}
            />
            <FieldError message={payoutState.fieldErrors?.reason} />
            <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={locked} pendingLabel="Removing…">
              Remove payout account
            </SubmitButton>
            <span style={{ fontSize: 12, lineHeight: 1.45, color: "hsl(var(--muted-foreground))" }}>
              The creator is emailed to add the new one. A verified creator needs a fresh identity check before the next release.
            </span>
          </form>
        )}
        {profile.adminPermissions && (
          <AdminAccessPanel
            // Saved access closes the editor and starts it afresh next time.
            key={`${profile.managesAdmins}:${profile.adminPermissions.join(",")}`}
            userId={profile.id}
            permissions={profile.adminPermissions}
            managesAdmins={profile.managesAdmins}
            canEdit={canManageAdmins && !isSelf}
            action={saveAccess}
            error={accessState.fieldErrors?.permission}
          />
        )}
        {canManageAdmins && !isAdmin && (
          <GrantAdminForm userId={profile.id} action={toggleAdmin} error={adminState.fieldErrors?.permission} disabled={isSelf || profile.suspended} />
        )}
        {canManageAdmins && isAdmin && (
          <form action={toggleAdmin}>
            <input type="hidden" name="user" value={profile.id} />
            <input type="hidden" name="admin" value="0" />
            <SubmitButton className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={isSelf} pendingLabel="Saving…">
              Remove admin rights
            </SubmitButton>
          </form>
        )}
        <span style={{ height: 1, background: "hsl(var(--border))", margin: "4px 0" }} />
        <form action={suspend}>
          <input type="hidden" name="user" value={profile.id} />
          <input type="hidden" name="suspend" value={profile.suspended ? "0" : "1"} />
          <SubmitButton
            className={`ms-btn ms-btn--${profile.suspended ? "secondary" : "destructive"} ms-btn--md`}
            style={{ width: "100%" }}
            disabled={locked}
            pendingLabel="Saving…"
          >
            {profile.suspended ? "Reinstate account" : "Suspend account"}
          </SubmitButton>
        </form>
        {last && <ActionMessage state={last} />}
        {resetState.link && (
          <Link href={resetState.link} style={{ fontSize: 12 }}>
            No mail is sent in development, the reset link →
          </Link>
        )}
        {canManageAdmins && !isAdmin && (
          <span style={{ fontSize: 12, lineHeight: 1.45, color: "hsl(var(--muted-foreground))" }}>
            A new admin turns on two-factor before their first admin page.
            {profile.creatorProfile && " They keep their creator dashboard, but another admin decides on their own campaigns."}
          </span>
        )}
        <span style={{ fontSize: 12, lineHeight: 1.45, color: "hsl(var(--muted-foreground))" }}>
          Suspending blocks sign-in and ends every session. It does not release or refund the{" "}
          <span className="numeric">{profile.escrowHeld}</span> they hold in escrow.
        </span>
      </div>
    </Panel>
  );
}

function UserTable({ list, query, role }: { list: UserSearchData; query: string; role: UserRoleFilter }) {
  const filter = ROLE_FILTERS.find((f) => f.key === role)!;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div className={styles.table}>
        <div className={styles.head} aria-hidden="true">
          {["User", "Role", "Joined", "Last sign-in", "Status"].map((h) => (
            <span key={h}>{h}</span>
          ))}
        </div>
        {list.results.length === 0 ? (
          <div style={{ padding: "32px 20px", textAlign: "center", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
            {query
              ? `No account matches “${query}”${role === "all" ? "" : ` in ${filter.label.toLowerCase()}`}.`
              : `No ${filter.label.toLowerCase()} yet.`}
          </div>
        ) : (
          <ul className={styles.list}>
            {list.results.map((u) => (
              <li key={u.id}>
                <Link href={usersHref({ q: query, role, user: u.id })} className={styles.row}>
                  <span className={styles.user}>
                    <Avatar initials={u.initials} photoUrl={u.photoUrl} size={36} fontSize={12} />
                    <span className={styles.identity}>
                      <span className={styles.name}>{u.name}</span>
                      <span className={`${styles.email} numeric`}>{u.email}</span>
                    </span>
                  </span>
                  <span className={styles.badges}>
                    <span className={styles.srOnly}>Role </span>
                    <Badge variant="neutral">{u.role}</Badge>
                    {u.managesAdmins && <Badge variant="outline">Manages admins</Badge>}
                  </span>
                  <span className="numeric">
                    <span className={styles.label}>Joined </span>
                    {u.joined}
                  </span>
                  <span className="numeric">
                    <span className={styles.label}>Last sign-in </span>
                    {u.lastSignIn}
                  </span>
                  <span className={u.suspended ? undefined : styles.quiet}>
                    <span className={styles.srOnly}>Status </span>
                    {u.suspended ? <Badge variant="destructive">Suspended</Badge> : <span className={styles.muted}>Active</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
      {list.truncated && (
        <p style={{ margin: 0, fontSize: 12, color: "hsl(var(--muted-foreground))" }}>
          Showing the {list.results.length} newest. Search by email, name or user id to find the rest.
        </p>
      )}
    </div>
  );
}

export function UserLookup({
  query,
  role,
  list,
  profile,
  backToResults,
  viewerId,
  canManageAdmins,
}: {
  query: string;
  role: UserRoleFilter;
  list: UserSearchData;
  profile: UserProfileData | null;
  /** The profile was picked from the list, so going back keeps the search; otherwise it goes to every account. */
  backToResults: boolean;
  viewerId: number;
  canManageAdmins: boolean;
}) {
  return (
    <div style={{ flex: 1, overflowY: "auto", minWidth: 0 }}>
      <div className={dash.page} style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
            Platform
          </div>
          <h2 className="font-display" style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.014em", fontWeight: 600, margin: 0 }}>
            Users
          </h2>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          {profile ? (
            <Link
              href={backToResults ? usersHref({ q: query, role }) : "/admin/users"}
              className="ms-btn ms-btn--ghost ms-btn--sm"
              style={{ gap: 6, marginLeft: -10 }}
            >
              <Icon name="arrow-left" size={16} style={{ width: 16, height: 16 }} />
              {backToResults && (query || role !== "all") ? "Back to results" : "All users"}
            </Link>
          ) : (
            <nav aria-label="Filter by role" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              {ROLE_FILTERS.map((f) => (
                <Link
                  key={f.key}
                  href={usersHref({ q: query, role: f.key })}
                  className={`ms-badge ${role === f.key ? "ms-badge--primary" : "ms-badge--outline"}`}
                  aria-current={role === f.key ? "page" : undefined}
                  style={{ gap: 6 }}
                >
                  {f.label}
                  <span className="numeric">{list.counts[f.key]}</span>
                </Link>
              ))}
            </nav>
          )}
          <div style={{ flex: 1 }} />
          <form action="/admin/users" className={dash.search}>
            {role !== "all" && <input type="hidden" name="role" value={role} />}
            <input
              type="search"
              name="q"
              className="ms-input"
              style={{ paddingLeft: 36 }}
              aria-label="Search users"
              placeholder="Email, name or user id"
              defaultValue={query}
            />
            <span
              style={{
                position: "absolute",
                left: 12,
                top: "50%",
                transform: "translateY(-50%)",
                pointerEvents: "none",
                color: "hsl(var(--muted-foreground))",
                display: "flex",
              }}
            >
              <Icon name="search" size={16} style={{ width: 16, height: 16 }} />
            </span>
          </form>
        </div>

        {!profile ? (
          <UserTable list={list} query={query} role={role} />
        ) : (
          <div className={`${dash.split} ${dash.splitNarrow}`}>
            <div style={{ display: "flex", flexDirection: "column", gap: 20, minWidth: 0 }}>
              <div
                style={{
                  border: "1px solid hsl(var(--border))",
                  borderRadius: "var(--radius-lg)",
                  background: "hsl(var(--surface))",
                  boxShadow: "var(--shadow-xs)",
                  overflow: "hidden",
                }}
              >
                <div style={{ padding: 20, display: "flex", flexWrap: "wrap", alignItems: "center", gap: 16, borderBottom: "1px solid hsl(var(--border))" }}>
                  {profile.creatorProfile?.profileImageUrl ? <Image src={profile.creatorProfile.profileImageUrl} alt="Creator profile" width={52} height={52} unoptimized style={{ width: 52, height: 52, borderRadius: "50%", objectFit: "cover", flexShrink: 0 }} /> : <Avatar initials={profile.initials} photoUrl={profile.photoUrl} size={52} fontSize={16} />}
                  <div style={{ display: "flex", flexDirection: "column", gap: 3, minWidth: 0 }}>
                    <span className="font-display" style={{ fontSize: 21, lineHeight: 1.3, fontWeight: 600, letterSpacing: "-0.010em" }}>
                      {profile.name}
                    </span>
                    <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
                      {profile.email} · user {profile.id} · joined {profile.joined}
                    </span>
                  </div>
                  <div style={{ marginLeft: "auto", display: "flex", alignItems: "center", gap: 8, flexShrink: 0 }}>
                    <Badge variant="neutral">{profile.role}</Badge>
                    {profile.managesAdmins && <Badge variant="outline">Manages admins</Badge>}
                    {profile.verified && (
                      <Badge variant="outline">
                        <Icon name="shield-check" size={12} style={{ width: 12, height: 12 }} />
                        Verified
                      </Badge>
                    )}
                    {profile.suspended && <Badge variant="destructive">Suspended</Badge>}
                  </div>
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
                  {profile.figures.map((f, i) => (
                    <div
                      key={f.label}
                      style={{
                        padding: "18px 20px",
                        borderRight: i === profile.figures.length - 1 ? undefined : "1px solid hsl(var(--border))",
                        display: "flex",
                        flexDirection: "column",
                        gap: 4,
                      }}
                    >
                      <span className="eyebrow" style={{ color: "hsl(var(--muted-foreground))" }}>
                        {f.label}
                      </span>
                      <span className="numeric" style={{ fontSize: 21, fontWeight: 600 }}>
                        {f.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {profile.creatorProfile && (
                <Panel title="Creator profile">
                  <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 14 }}>
                    {profile.creatorProfile.coverImageUrl ? (
                      <Image src={profile.creatorProfile.coverImageUrl} alt="Creator cover" width={900} height={240} unoptimized style={{ width: "100%", height: 150, objectFit: "cover", borderRadius: 12, border: "1px solid hsl(var(--border))" }} />
                    ) : (
                      <div style={{ height: 96, borderRadius: 12, background: "hsl(var(--secondary))", border: "1px solid hsl(var(--border))" }} />
                    )}
                    <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
                      {profile.creatorProfile.profileImageUrl ? <Image src={profile.creatorProfile.profileImageUrl} alt="Creator profile" width={44} height={44} unoptimized style={{ width: 44, height: 44, borderRadius: "50%", objectFit: "cover" }} /> : <Avatar initials={profile.initials} size={44} fontSize={14} />}
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 14, fontWeight: 600 }}>{profile.name}</div>
                        <div style={{ fontSize: 12, color: "hsl(var(--muted-foreground))" }}>{profile.creatorProfile.location}</div>
                      </div>
                      <Link href={`/creators/${profile.creatorProfile.creatorId}`} target="_blank" className="ms-btn ms-btn--secondary ms-btn--sm" style={{ marginLeft: "auto", flexShrink: 0 }}>View profile</Link>
                    </div>
                    {profile.creatorProfile.bio && <p style={{ margin: 0, fontSize: 13, lineHeight: 1.6, color: "hsl(var(--muted-foreground))" }}>{profile.creatorProfile.bio}</p>}
                  </div>
                </Panel>
              )}

              <Panel title="Donations">
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 110px 110px 120px 130px",
                    minWidth: 740,
                    gap: 14,
                    padding: "12px 20px",
                    borderBottom: "1px solid hsl(var(--border))",
                    background: "hsl(var(--canvas))",
                  }}
                >
                  {["Campaign", "Donated", "In escrow", "Date", "State"].map((h) => (
                    <span key={h} style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>
                      {h}
                    </span>
                  ))}
                </div>
                {profile.pledges.length === 0 && (
                  <div style={{ padding: "16px 20px", fontSize: 13, color: "hsl(var(--muted-foreground))" }}>No donations on this account.</div>
                )}
                {profile.pledges.map((p, i) => (
                  <div
                    key={p.id}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "1fr 110px 110px 120px 130px",
                      minWidth: 740,
                      gap: 14,
                      padding: "13px 20px",
                      borderBottom: i === profile.pledges.length - 1 ? undefined : "1px solid hsl(var(--border))",
                      alignItems: "center",
                    }}
                  >
                    <span style={{ fontSize: 13, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{p.campaign}</span>
                    <span className="numeric" style={{ fontSize: 13, fontWeight: 600 }}>
                      {p.pledged}
                    </span>
                    <span className="numeric" style={{ fontSize: 13 }}>
                      {p.inEscrow}
                    </span>
                    <span className="numeric" style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>
                      {p.date}
                    </span>
                    <StatusBadge status={p.status} />
                  </div>
                ))}
              </Panel>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <Panel title="Account">
                <div style={{ display: "flex", flexDirection: "column" }}>
                  {profile.account.map((row, i) => (
                    <div
                      key={row.label}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        padding: "13px 20px",
                        borderBottom: i === profile.account.length - 1 ? undefined : "1px solid hsl(var(--border))",
                      }}
                    >
                      <span style={{ fontSize: 13, color: "hsl(var(--muted-foreground))" }}>{row.label}</span>
                      <span className="numeric" style={{ fontSize: 13, fontWeight: 500 }}>
                        {row.label === "Two-factor" ? <Badge variant="neutral">{row.value}</Badge> : row.value}
                      </span>
                    </div>
                  ))}
                </div>
              </Panel>
              <Actions key={profile.id} profile={profile} isSelf={profile.id === viewerId} canManageAdmins={canManageAdmins} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
