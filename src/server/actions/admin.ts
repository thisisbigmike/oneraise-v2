"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { all, get, run, tx } from "../db";
import { clientIp, getViewer } from "../auth";
import { PREVIEW_LINKS, issueToken, lockedUntil } from "../account";
import { clearTwoFactor } from "../two-factor";
import { setDonorPhoto } from "../donor-photo";
import { notifyPayoutCleared, notifyRefund, notifyStageReleased, sendResetEmail } from "../notify";
import {
  DISPUTE_DEADLINE,
  DomainError,
  OPEN_DISPUTE,
  audit,
  campaignById,
  launchCampaign,
  milestoneTarget,
  refundCampaign,
  refundMilestone,
  releaseMilestone,
  type Actor,
  type MilestoneRow,
} from "../domain";
import { HOUR, usd } from "@/lib/format";
import type { ActionState } from "@/lib/view-models";
import { ADMIN_PERMISSIONS, ALL_PERMISSIONS, presetName, type AdminPermission } from "@/lib/admin-permissions";

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

class Refusal extends Error {}

/**
 * Staff never decide on a campaign they run themselves (releases, holds,
 * disputes, identity, moderation): another admin has to.
 */
async function notOwnCampaign(actor: { id: number | null }, campaignId: number) {
  const own = await get("SELECT 1 FROM campaigns c JOIN creators cr ON cr.id = c.creator_id WHERE c.id = ? AND cr.owner_user_id = ?", campaignId, actor.id);
  if (own) throw new Refusal("This is your own campaign, so another admin has to decide.");
}

type Staff = Actor & { managesAdmins: boolean };

/** Every admin action re-checks the role: rendering a button is not a permission. */
async function staff(permission?: AdminPermission): Promise<Staff> {
  const viewer = await getViewer();
  if (!viewer || viewer.role !== "admin") throw new Refusal("Only trust & safety staff can do that.");
  if (!viewer.twoFactor) throw new Refusal("Turn on two-factor before using admin tools.");
  if (permission && !viewer.permissions.includes(permission)) throw new Refusal("Your admin access doesn't include this. Ask an admin who manages admins.");
  return { id: viewer.id, name: viewer.name, source: await clientIp(), managesAdmins: viewer.managesAdmins };
}

async function guarded(fn: () => Promise<ActionState>): Promise<ActionState> {
  try {
    const result = await fn();
    revalidatePath("/", "layout");
    return result;
  } catch (error) {
    if (error instanceof Refusal || error instanceof DomainError) return { error: error.message };
    throw error;
  }
}

/** For buttons that submit without showing a result: refusals simply do nothing. */
async function quietly(fn: () => Promise<unknown>): Promise<void> {
  try {
    await fn();
  } catch (error) {
    if (!(error instanceof Refusal || error instanceof DomainError)) throw error;
  }
  revalidatePath("/", "layout");
}

export async function decideDispute(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("disputes");
    const option = text(formData.get("option"));
    const reason = text(formData.get("reason"));
    if (reason.length < 10) return { fieldErrors: { reason: "Record why, both parties see this reason." } };
    const d = await get<{ id: number; code: string; milestone_id: number; assignee_id: number | null }>(
      `SELECT id, code, milestone_id, assignee_id FROM disputes WHERE id = ? AND ${OPEN_DISPUTE}`,
      Number(formData.get("dispute")),
    );
    if (!d) return { error: "This case has already been decided." };
    const m = (await get<MilestoneRow>("SELECT * FROM milestones WHERE id = ?", d.milestone_id))!;
    await notOwnCampaign(actor, m.campaign_id);
    const c = (await campaignById(m.campaign_id))!;
    const now = Date.now();

    if (option === "more_evidence") {
      await tx(async () => {
        await run(
          "UPDATE disputes SET status = 'awaiting_creator', deadline_at = ?, assignee_id = COALESCE(assignee_id, ?) WHERE id = ?",
          now + DISPUTE_DEADLINE,
          actor.id,
          d.id,
        );
        await audit(actor, "Dispute", `${milestoneTarget(c, m)} · case ${d.code}`, `More evidence requested: ${reason}`, null);
      });
      return { ok: true, message: `Recorded. ${c.creator_name} has five more days to add evidence.` };
    }
    if (option !== "release" && option !== "refund") return { error: "Choose a decision." };

    let refundCode: string | null = null;
    await tx(async () => {
      if (option === "release") await releaseMilestone(m.id, actor, `Case ${d.code}: ${reason}`);
      else refundCode = await refundMilestone(m.id, actor, `Case ${d.code}: ${reason}`);
      await run(
        "UPDATE disputes SET status = 'resolved', decision = ?, decided_by = ?, decided_at = ?, reason = ?, assignee_id = COALESCE(assignee_id, ?) WHERE id = ?",
        option,
        actor.id,
        now,
        reason,
        actor.id,
        d.id,
      );
    });
    if (option === "release") after(() => notifyStageReleased(m.id));
    else after(() => notifyRefund(refundCode));
    return {
      ok: true,
      message:
        option === "release"
          ? `Released to ${c.creator_name}. Both parties have been notified with your reason.`
          : "Refund queued to every donor on this campaign. The campaign is paused for review.",
    };
  });
}

type ReleaseState = "clear" | "held" | "blocked" | "stale-kyc";

async function releaseState(m: MilestoneRow): Promise<ReleaseState | null> {
  if (m.state !== "submitted" || (m.window_ends_at ?? Infinity) > Date.now()) return null;
  if (await get(`SELECT 1 FROM disputes WHERE milestone_id = ? AND ${OPEN_DISPUTE}`, m.id)) return "blocked";
  const c = (await campaignById(m.campaign_id))!;
  if (c.kyc_status !== "verified") return "stale-kyc";
  return m.held_by ? "held" : "clear";
}

export async function releaseFromQueue(formData: FormData): Promise<void> {
  await quietly(async () => {
    const actor = await staff("releases");
    const m = await get<MilestoneRow>("SELECT * FROM milestones WHERE id = ?", Number(formData.get("milestone")));
    const state = m ? await releaseState(m) : null;
    if (!m || (state !== "clear" && state !== "held")) throw new Refusal("Not releasable.");
    await notOwnCampaign(actor, m.campaign_id);
    await releaseMilestone(
      m.id,
      actor,
      state === "held" ? "Hold lifted after review. Evidence complete against terms." : "Window closed with no disputes. Evidence complete against terms.",
    );
    after(() => notifyStageReleased(m.id));
  });
}

export async function holdRelease(formData: FormData): Promise<void> {
  await quietly(async () => {
    const actor = await staff("releases");
    const m = await get<MilestoneRow>("SELECT * FROM milestones WHERE id = ?", Number(formData.get("milestone")));
    if (!m || await releaseState(m) !== "clear") throw new Refusal("Not holdable.");
    await notOwnCampaign(actor, m.campaign_id);
    const c = (await campaignById(m.campaign_id))!;
    await tx(async () => {
      await run("UPDATE milestones SET held_by = ?, held_at = ? WHERE id = ?", actor.id, Date.now(), m.id);
      await audit(actor, "Hold", milestoneTarget(c, m), "Held from the release queue for a closer look.", m.amount);
    });
  });
}

export async function releaseAllClear(): Promise<void> {
  await quietly(async () => {
    const actor = await staff("releases");
    // The batch skips the admin's own campaigns; another admin releases those.
    const due = await all<MilestoneRow>(
      `SELECT m.* FROM milestones m JOIN campaigns c ON c.id = m.campaign_id JOIN creators cr ON cr.id = c.creator_id
       WHERE m.state = 'submitted' AND m.window_ends_at <= ? AND cr.owner_user_id IS DISTINCT FROM ?`,
      Date.now(),
      actor.id,
    );
    await tx(async () => {
      for (const m of due) {
        if (await releaseState(m) === "clear") {
          await releaseMilestone(m.id, actor, "Window closed with no disputes. Released in a batch from the queue.");
          after(() => notifyStageReleased(m.id));
        }
      }
    });
  });
}

export async function decideIdentity(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("identity");
    const option = text(formData.get("option"));
    const note = text(formData.get("reason"));
    if (note.length < 5) return { fieldErrors: { reason: "Leave a note for the audit log." } };
    const check = await get<{ id: number; creator_id: number; status: string }>(
      "SELECT id, creator_id, status FROM identity_checks WHERE id = ? AND status IN ('incomplete', 'ready', 'resubmitted')",
      Number(formData.get("check")),
    );
    if (!check) return { error: "This check has already been decided." };
    if (await get("SELECT 1 FROM creators WHERE id = ? AND owner_user_id = ?", check.creator_id, actor.id)) {
      throw new Refusal("This is your own identity check, so another admin has to decide.");
    }
    const creator = (await get<{ name: string }>("SELECT name FROM creators WHERE id = ?", check.creator_id))!;
    const now = Date.now();

    if (option === "request") {
      await tx(async () => {
        await run("UPDATE identity_checks SET status = 'incomplete', note = ? WHERE id = ?", note, check.id);
        await audit(actor, "Identity", `${creator.name} · documents requested`, note, null);
      });
      return { ok: true, message: `${creator.name} has been asked for the missing documents.` };
    }
    if (option === "verify") {
      let launched = 0;
      await tx(async () => {
        await run("UPDATE identity_checks SET status = 'verified', decided_at = ?, decided_by = ?, note = ? WHERE id = ?", now, actor.id, note, check.id);
        await run("UPDATE creators SET kyc_status = 'verified', kyc_verified_at = ? WHERE id = ?", now, check.creator_id);
        for (const draft of await all<{ id: number }>("SELECT id FROM campaigns WHERE creator_id = ? AND status = 'draft'", check.creator_id)) {
          if (await launchCampaign(draft.id, now)) launched++;
        }
        await audit(actor, "Identity", `${creator.name} · verified`, note, null);
      });
      return { ok: true, message: `${creator.name} is verified${launched ? ` and ${launched === 1 ? "their campaign is" : `${launched} campaigns are`} now live` : ""}.` };
    }
    if (option === "reject") {
      await tx(async () => {
        await run("UPDATE identity_checks SET status = 'rejected', decided_at = ?, decided_by = ?, note = ? WHERE id = ?", now, actor.id, note, check.id);
        await run("UPDATE creators SET kyc_status = 'rejected' WHERE id = ?", check.creator_id);
        for (const live of await all<{ id: number }>("SELECT id FROM campaigns WHERE creator_id = ? AND status IN ('live', 'paused')", check.creator_id)) {
          const code = await refundCampaign(live.id, actor, `Identity rejected: ${note}`, "Identity rejected", "refunded", "Identity");
          after(() => notifyRefund(code));
        }
        await audit(actor, "Identity", `${creator.name} · rejected`, note, null);
      });
      return { ok: true, message: `${creator.name} was rejected. Anything they held in escrow is queued back to donors.` };
    }
    return { error: "Choose a decision." };
  });
}

async function settleIfDone(batchId: number) {
  const outstanding = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM refunds WHERE batch_id = ? AND status != 'paid'", batchId))!.n;
  if (outstanding === 0) await run("UPDATE refund_batches SET status = 'settled', settled_at = ? WHERE id = ? AND status = 'queued'", Date.now(), batchId);
}

async function runBatch(actor: Actor, batchId: number) {
  const b = await get<{ id: number; code: string; campaign_id: number; status: string }>(
    "SELECT id, code, campaign_id, status FROM refund_batches WHERE id = ?",
    batchId,
  );
  if (!b || b.status !== "queued") return;
  const pending = (await get<{ n: number; total: number }>(
    "SELECT COUNT(*) AS n, COALESCE(SUM(amount), 0) AS total FROM refunds WHERE batch_id = ? AND status != 'paid'",
    b.id,
  ))!;
  await run(
    "UPDATE refunds SET status = 'paid', paid_at = ?, failure_reason = NULL, failure_action = NULL WHERE batch_id = ? AND status != 'paid'",
    Date.now(),
    b.id,
  );
  await settleIfDone(b.id);
  const title = (await campaignById(b.campaign_id))?.title ?? "Campaign";
  await audit(actor, "Refund", `${title} · batch ${b.code}`, `Batch run: ${pending.n} refunds sent to donors' cards.`, pending.total);
}

export async function runRefundBatch(formData: FormData): Promise<void> {
  await quietly(async () => {
    const actor = await staff("refunds");
    await tx(async () => await runBatch(actor, Number(formData.get("batch"))));
  });
}

export async function runQueuedBatches(): Promise<void> {
  await quietly(async () => {
    const actor = await staff("refunds");
    const batches = await all<{ id: number }>(
      `SELECT b.id FROM refund_batches b WHERE b.status = 'queued'
       AND NOT EXISTS (SELECT 1 FROM refunds r WHERE r.batch_id = b.id AND r.status = 'failed')`,
    );
    await tx(async () => {
      for (const b of batches) await runBatch(actor, b.id);
    });
  });
}

export async function resolveFailedRefund(formData: FormData): Promise<void> {
  await quietly(async () => {
    const actor = await staff("refunds");
    const r = await get<{ id: number; batch_id: number; amount: number; failure_action: string | null; backer_name: string; code: string }>(
      `SELECT r.id, r.batch_id, r.amount, r.failure_action, p.backer_name, b.code
       FROM refunds r JOIN pledges p ON p.id = r.pledge_id JOIN refund_batches b ON b.id = r.batch_id
       WHERE r.id = ? AND r.status = 'failed'`,
      Number(formData.get("refund")),
    );
    if (!r) throw new Refusal("Already resolved.");
    await tx(async () => {
      await run("UPDATE refunds SET status = 'paid', paid_at = ?, failure_reason = NULL WHERE id = ?", Date.now(), r.id);
      await settleIfDone(r.batch_id);
      await audit(actor, "Refund", `${r.backer_name} · batch ${r.code}`, `Failed refund resolved: ${r.failure_action ?? "retried"}.`, r.amount);
    });
  });
}

export async function decideModeration(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("moderation");
    const option = text(formData.get("option"));
    const policy = text(formData.get("policy"));
    const c = await campaignById(Number(formData.get("campaign")));
    if (!c) return { error: "That campaign no longer exists." };
    await notOwnCampaign(actor, c.id);
    const now = Date.now();
    const reports = (await get<{ n: number }>("SELECT COUNT(*) AS n FROM reports WHERE campaign_id = ? AND status = 'open'", c.id))!.n;
    if (reports === 0) return { error: "These reports have already been handled." };

    if (option === "takedown") {
      const code = await refundCampaign(c.id, actor, `Policy ${policy}. ${reports} reports.`, "Campaign taken down", "taken_down", "Takedown");
      after(() => notifyRefund(code));
      await run("UPDATE creators SET barred_at = ? WHERE id = ?", now, c.creator_id);
      await run("UPDATE reports SET status = 'actioned', resolved_at = ? WHERE campaign_id = ? AND status = 'open'", now, c.id);
      return {
        ok: true,
        message: `Taken down. ${code ? `Refund batch ${code} queued for ${usd(c.raised - c.released - c.refunded_total)}.` : "Nothing was held to refund."} A second moderator reviews takedowns within 24 hours.`,
      };
    }
    if (option === "pause") {
      await tx(async () => {
        await run("UPDATE campaigns SET status = 'paused', paused_until = ? WHERE id = ?", now + 7 * 24 * HOUR, c.id);
        await run("UPDATE reports SET status = 'actioned', resolved_at = ? WHERE campaign_id = ? AND status = 'open'", now, c.id);
        await audit(actor, "Moderation", `${c.title} · paused 7 days`, `Policy ${policy}. Creator warned to fix the listed breaches.`, null);
      });
      return { ok: true, message: "Paused for seven days. The creator has been told what to fix." };
    }
    if (option === "dismiss") {
      await tx(async () => {
        await run("UPDATE reports SET status = 'dismissed', resolved_at = ? WHERE campaign_id = ? AND status = 'open'", now, c.id);
        await audit(actor, "Moderation", `${c.title} · reports dismissed`, `${reports} reports reviewed; no breach found.`, null);
      });
      return { ok: true, message: "Reports dismissed. The campaign stays live." };
    }
    return { error: "Choose a decision." };
  });
}

async function targetUser(formData: FormData, actor: Staff) {
  const user = await get<{ id: number; name: string; email: string; role: string; suspended_at: number | null }>(
    "SELECT id, name, email, role, suspended_at FROM users WHERE id = ?",
    Number(formData.get("user")),
  );
  if (!user) throw new Refusal("That account no longer exists.");
  if (user.id === actor.id) throw new Refusal("You can't change your own account from here.");
  // Otherwise any admin could suspend, or reset the password of, the people who appoint admins.
  if (user.role === "admin" && !actor.managesAdmins) throw new Refusal("Only an admin who manages admins can change another admin's account.");
  return user;
}

interface Access {
  manages: boolean;
  permissions: AdminPermission[];
}

/** The access form: an admin who manages admins has everything; anyone else needs at least one area. */
function readAccess(formData: FormData): Access | null {
  if (formData.get("manage") === "1") return { manages: true, permissions: ALL_PERMISSIONS };
  const chosen = new Set(formData.getAll("permission").map(String));
  const permissions = ALL_PERMISSIONS.filter((p) => chosen.has(p));
  return permissions.length ? { manages: false, permissions } : null;
}

function describeAccess({ manages, permissions }: Access): string {
  if (manages) return "full access, and can manage admins";
  const labels = ADMIN_PERMISSIONS.filter((p) => permissions.includes(p.key)).map((p) => p.label);
  return `${presetName(permissions)} (${labels.join(", ")})`;
}

// NULL stored permissions mean everything; only managers are stored that way.
const storedAccess = (access: Access) => [access.manages ? 1 : 0, access.manages ? null : JSON.stringify(access.permissions)] as const;

export async function setAdmin(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff();
    if (!actor.managesAdmins) throw new Refusal("Only an admin who manages admins can do that.");
    const user = await targetUser(formData, actor);
    if (formData.get("admin") === "1") {
      if (user.role === "admin") return { error: `${user.name} is already an admin.` };
      if (user.suspended_at) return { error: "Reinstate the account before making it an admin." };
      const access = readAccess(formData);
      if (!access) return { fieldErrors: { permission: "Choose at least one area they can work in." } };
      await tx(async () => {
        await run("UPDATE users SET role = 'admin', manages_admins = ?, admin_permissions = ? WHERE id = ?", ...storedAccess(access), user.id);
        await audit(actor, "Account", `${user.name} · made admin`, `Admin rights granted to ${user.email}: ${describeAccess(access)}.`, null);
      });
      return { ok: true, message: `${user.name} is now an admin: ${describeAccess(access)}.` };
    }
    if (user.role !== "admin") return { error: `${user.name} isn't an admin.` };
    // Someone who still owns a creator profile goes back to being its creator.
    const role = (await get("SELECT 1 FROM creators WHERE owner_user_id = ?", user.id)) ? "creator" : "donor";
    await tx(async () => {
      await run("UPDATE users SET role = ?, manages_admins = 0, admin_permissions = NULL, staff_title = NULL WHERE id = ?", role, user.id);
      await audit(actor, "Account", `${user.name} · admin removed`, `Admin rights removed; now a ${role}.`, null);
    });
    return { ok: true, message: `${user.name} is no longer an admin.` };
  });
}

export async function setAdminAccess(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff();
    if (!actor.managesAdmins) throw new Refusal("Only an admin who manages admins can do that.");
    const user = await targetUser(formData, actor);
    if (user.role !== "admin") return { error: `${user.name} isn't an admin.` };
    const access = readAccess(formData);
    if (!access) return { fieldErrors: { permission: "Choose at least one area they can work in." } };
    await tx(async () => {
      await run("UPDATE users SET manages_admins = ?, admin_permissions = ? WHERE id = ?", ...storedAccess(access), user.id);
      await audit(actor, "Account", `${user.name} · admin access changed`, `Now ${describeAccess(access)}.`, null);
    });
    return { ok: true, message: `Saved. ${user.name} now has ${describeAccess(access)}.` };
  });
}

export async function setSuspended(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    const suspend = formData.get("suspend") === "1";
    await tx(async () => {
      await run("UPDATE users SET suspended_at = ? WHERE id = ?", suspend ? Date.now() : null, user.id);
      if (suspend) await run("DELETE FROM sessions WHERE user_id = ?", user.id);
      await audit(actor, "Account", `${user.name} · ${suspend ? "suspended" : "reinstated"}`, suspend ? "Sign-in blocked. Escrow unaffected." : "Suspension lifted.", null);
    });
    return { ok: true, message: suspend ? `${user.name} is suspended and signed out everywhere.` : `${user.name} can sign in again.` };
  });
}

/** For a picture that shouldn't be on the site: it comes off every page straight away. */
export async function removePhoto(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    await setDonorPhoto(user.id, null);
    await audit(actor, "Account", `${user.name} · profile picture removed`, "Removed from every page by support.", null);
    return { ok: true, message: `${user.name}'s profile picture is off the site.` };
  });
}

export async function sendResetFor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    const token = await issueToken(user.id, "reset", 24 * HOUR);
    after(() => sendResetEmail(user, token, { bySupport: true }));
    await audit(actor, "Account", `${user.name} · password reset sent`, "Reset link issued by support.", null);
    return {
      ok: true,
      message: `A reset link is on its way to ${user.email}.`,
      link: PREVIEW_LINKS ? `/reset-password?token=${token}` : undefined,
    };
  });
}

export async function resetTwoFactor(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    await tx(async () => {
      await clearTwoFactor(user.id);
      await audit(actor, "Account", `${user.name} · two-factor reset`, "Two-factor cleared by support; the user sets it up again from their account.", null);
    });
    return { ok: true, message: `Two-factor reset for ${user.name}.` };
  });
}

/* ------------------------------------------------------------------ */
/* Support inbox, campaigns, payouts, newsletter                       */
/* ------------------------------------------------------------------ */

export async function setMessageStatus(formData: FormData): Promise<void> {
  await quietly(async () => {
    const actor = await staff("inbox");
    const handled = formData.get("status") === "handled";
    await run(
      "UPDATE contact_messages SET status = ?, handled_at = ?, handled_by = ? WHERE id = ?",
      handled ? "handled" : "open",
      handled ? Date.now() : null,
      handled ? actor.id : null,
      Number(formData.get("message")),
    );
  });
}

/** Pause, resume or take down any campaign, reported or not. */
export async function decideCampaign(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("campaigns");
    const c = await campaignById(Number(formData.get("campaign")));
    if (!c) throw new Refusal("That campaign no longer exists.");
    await notOwnCampaign(actor, c.id);
    const option = text(formData.get("option"));
    const reason = text(formData.get("reason"));
    if (reason.length < 10) return { fieldErrors: { reason: "Say why in a sentence; it goes in the audit log." } };

    if (option === "pause") {
      if (c.status !== "live") throw new Refusal("Only a live campaign can be paused.");
      await tx(async () => {
        await run("UPDATE campaigns SET status = 'paused', paused_until = NULL WHERE id = ?", c.id);
        await audit(actor, "Moderation", `${c.title} · paused`, reason, null);
      });
      return { ok: true, message: `${c.title} is paused. It stays off new donations until you resume it.` };
    }
    if (option === "resume") {
      if (c.status !== "paused") throw new Refusal("Only a paused campaign can be resumed.");
      await tx(async () => {
        await run("UPDATE campaigns SET status = 'live', paused_until = NULL WHERE id = ?", c.id);
        await audit(actor, "Moderation", `${c.title} · resumed`, reason, null);
      });
      return { ok: true, message: `${c.title} is live again.` };
    }
    if (option === "takedown") {
      if (!["draft", "live", "paused"].includes(c.status)) throw new Refusal("This campaign has already ended.");
      const code = await refundCampaign(c.id, actor, reason, "Campaign taken down", "taken_down", "Takedown");
      after(() => notifyRefund(code));
      return { ok: true, message: `${c.title} is taken down.${code ? ` Refund batch ${code} is queued for its donors.` : ""}` };
    }
    return { error: "Choose a decision." };
  });
}

/**
 * Support's half of "contact support to change the payout account": remove
 * the one on file so the creator can add the new one. A verified creator goes
 * back to needing a fresh identity check, which holds releases until then.
 */
export async function clearPayoutAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    const reason = text(formData.get("reason"));
    if (reason.length < 10) return { fieldErrors: { reason: "Note how the creator asked and how you confirmed it's them." } };
    const creator = await get<{ id: number; payout_account: string | null }>("SELECT id, payout_account FROM creators WHERE owner_user_id = ?", user.id);
    if (!creator?.payout_account) return { error: "There's no payout account on file to remove." };
    await tx(async () => {
      await run(
        `UPDATE creators SET payout_account = NULL, payout_details = NULL,
           kyc_status = CASE WHEN kyc_status = 'verified' THEN 'stale' ELSE kyc_status END,
           kyc_verified_at = CASE WHEN kyc_status = 'verified' THEN NULL ELSE kyc_verified_at END
         WHERE id = ?`,
        creator.id,
      );
      await audit(actor, "Identity", `${user.name} · payout account removed (${creator.payout_account})`, reason, null);
    });
    after(() => notifyPayoutCleared(user.id));
    return { ok: true, message: `Removed. ${user.name} has been emailed to add the new account; releases wait for a fresh identity check.` };
  });
}

export async function unlockSignIn(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const actor = await staff("users");
    const user = await targetUser(formData, actor);
    if (!(await lockedUntil(user.email))) return { error: "Sign-in isn't locked." };
    await tx(async () => {
      // A success after the failures is what lifts the lock (account.ts).
      await run("INSERT INTO login_attempts (email, at, ip, success) VALUES (?, ?, 'admin', 1)", user.email, Date.now());
      await audit(actor, "Account", `${user.name} · sign-in unlocked`, "Unlocked by support.", null);
    });
    return { ok: true, message: `${user.name} can sign in again.` };
  });
}

export async function setNewsletterSubscription(formData: FormData): Promise<void> {
  await quietly(async () => {
    await staff("newsletter");
    const subscribed = formData.get("subscribed") === "1";
    await run("UPDATE newsletter_subscribers SET unsubscribed_at = ? WHERE id = ?", subscribed ? null : Date.now(), Number(formData.get("subscriber")));
  });
}
