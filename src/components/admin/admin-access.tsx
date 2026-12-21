"use client";

import { useState } from "react";
import { FieldError, SubmitButton } from "@/components/ui/form-status";
import { ADMIN_PERMISSIONS, PERMISSION_PRESETS, presetName, type AdminPermission } from "@/lib/admin-permissions";

const hint = { fontSize: 12, lineHeight: 1.45, color: "hsl(var(--muted-foreground))" } as const;
const box = { display: "flex", flexDirection: "column", gap: 8, padding: 12, borderRadius: 10, background: "hsl(var(--canvas))" } as const;

/** "Support: Users, Support inbox, Email log", or full access for an admin who manages admins. */
export function accessSummary(permissions: AdminPermission[], managesAdmins: boolean): { title: string; detail: string } {
  if (managesAdmins) return { title: "Full access · manages admins", detail: "Every area, plus making admins and changing their access." };
  const labels = ADMIN_PERMISSIONS.filter((p) => permissions.includes(p.key)).map((p) => p.label);
  return { title: presetName(permissions), detail: labels.join(", ") };
}

/**
 * What an admin can see and do: start from a preset, then switch single
 * areas on or off. Managing admins means every area, so it locks the rest.
 * Nothing is ticked for a new admin, so access is always chosen on purpose.
 */
function AccessFields({ initial, initialManages, error }: { initial: AdminPermission[]; initialManages: boolean; error?: string }) {
  const [manages, setManages] = useState(initialManages);
  const [chosen, setChosen] = useState<AdminPermission[]>(initial);
  const current = presetName(chosen);
  const toggle = (key: AdminPermission) => setChosen((list) => (list.includes(key) ? list.filter((k) => k !== key) : [...list, key]));

  return (
    <>
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <span style={{ fontSize: 12, fontWeight: 500 }}>Start from</span>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {PERMISSION_PRESETS.map((p) => {
            const active = !manages && chosen.length > 0 && current === p.name;
            return (
              <button
                key={p.name}
                type="button"
                className={`ms-btn ms-btn--${active ? "primary" : "secondary"} ms-btn--sm`}
                aria-pressed={active}
                onClick={() => {
                  setManages(false);
                  setChosen(p.permissions);
                }}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      </div>
      <fieldset style={{ border: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }} aria-describedby={error ? "access-error" : undefined}>
        <legend style={{ fontSize: 12, fontWeight: 500, padding: 0, marginBottom: 6 }}>What they can see and do</legend>
        {ADMIN_PERMISSIONS.map((p) => (
          <label key={p.key} style={{ display: "flex", alignItems: "flex-start", gap: 8, cursor: manages ? "default" : "pointer" }}>
            <input
              type="checkbox"
              name="permission"
              value={p.key}
              checked={manages || chosen.includes(p.key)}
              disabled={manages}
              onChange={() => toggle(p.key)}
              style={{ marginTop: 3, flexShrink: 0 }}
            />
            <span style={{ display: "flex", flexDirection: "column", gap: 1 }}>
              <span style={{ fontSize: 13, fontWeight: 500 }}>{p.label}</span>
              <span style={hint}>{p.description}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 8, paddingTop: 8, borderTop: "1px solid hsl(var(--border))", cursor: "pointer" }}>
        <input type="checkbox" name="manage" value="1" checked={manages} onChange={(e) => setManages(e.target.checked)} style={{ marginTop: 3, flexShrink: 0 }} />
        <span style={{ display: "flex", flexDirection: "column", gap: 1 }}>
          <span style={{ fontSize: 13, fontWeight: 500 }}>Manages admins</span>
          <span style={hint}>Every area above, plus making admins, changing their access and removing them.</span>
        </span>
      </label>
      <span id="access-error">
        <FieldError message={error} />
      </span>
    </>
  );
}

/** Making someone an admin: closed until asked for, then the access to give them. */
export function GrantAdminForm({ userId, action, error, disabled }: { userId: number; action: (formData: FormData) => void; error?: string; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" className="ms-btn ms-btn--secondary ms-btn--md" style={{ width: "100%" }} disabled={disabled} onClick={() => setOpen(true)}>
        Make admin…
      </button>
    );
  return (
    <form action={action} style={box}>
      <input type="hidden" name="user" value={userId} />
      <input type="hidden" name="admin" value="1" />
      <span style={{ fontSize: 13, fontWeight: 500 }}>Admin access</span>
      <span style={hint}>They only see the areas you tick. Everything they do is in the audit log.</span>
      <AccessFields initial={[]} initialManages={false} error={error} />
      <div style={{ display: "flex", gap: 8 }}>
        <SubmitButton className="ms-btn ms-btn--primary ms-btn--md" style={{ flex: 1 }} pendingLabel="Saving…">
          Make admin
        </SubmitButton>
        <button type="button" className="ms-btn ms-btn--ghost ms-btn--md" onClick={() => setOpen(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/** An admin's current access, and for an admin who manages admins, a way to change it. */
export function AdminAccessPanel({
  userId,
  permissions,
  managesAdmins,
  canEdit,
  action,
  error,
}: {
  userId: number;
  permissions: AdminPermission[];
  managesAdmins: boolean;
  canEdit: boolean;
  action: (formData: FormData) => void;
  error?: string;
}) {
  const [editing, setEditing] = useState(false);
  const summary = accessSummary(permissions, managesAdmins);

  if (!editing)
    return (
      <div style={box}>
        <span style={{ fontSize: 12, fontWeight: 500, color: "hsl(var(--muted-foreground))" }}>Admin access</span>
        <span style={{ fontSize: 13, fontWeight: 500 }}>{summary.title}</span>
        <span style={hint}>{summary.detail}</span>
        {canEdit && (
          <button type="button" className="ms-btn ms-btn--secondary ms-btn--sm" style={{ alignSelf: "flex-start" }} onClick={() => setEditing(true)}>
            Change access
          </button>
        )}
      </div>
    );
  return (
    <form action={action} style={box}>
      <input type="hidden" name="user" value={userId} />
      <span style={{ fontSize: 13, fontWeight: 500 }}>Change admin access</span>
      <AccessFields initial={permissions} initialManages={managesAdmins} error={error} />
      <div style={{ display: "flex", gap: 8 }}>
        <SubmitButton className="ms-btn ms-btn--primary ms-btn--md" style={{ flex: 1 }} pendingLabel="Saving…">
          Save access
        </SubmitButton>
        <button type="button" className="ms-btn ms-btn--ghost ms-btn--md" onClick={() => setEditing(false)}>
          Cancel
        </button>
      </div>
    </form>
  );
}
