"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { all, get, run, tx } from "../db";
import { getViewer } from "../auth";
import { seal } from "../secret-box";
import { evidenceAccess, photoId, readProof, storedPhotos } from "../evidence";
import { removeFile, storeDataUrl, storeFile } from "../files";
import { notifyStageSubmitted } from "../notify";
import { reportError } from "../rollbar";
import { head } from "@vercel/blob";
import { EVIDENCE_PHOTOS } from "@/lib/evidence";
import { IDENTITY_DOCUMENTS, IDENTITY_FILE_TYPES, IDENTITY_MAX_BYTES, identityFolder } from "@/lib/identity";
import { OPEN_DISPUTE, REVIEW_WINDOW, campaignById, launchCampaign, type MilestoneRow } from "../domain";
import { ACTIVE_CAMPAIGN_COOKIE } from "../queries/creator";
import { initialsOf, stageNumber, usd } from "@/lib/format";
import type { ActionState, CampaignWizardDraft, Viewer } from "@/lib/view-models";
import { CAMPAIGN_CATEGORIES, CAMPAIGN_CURRENCIES, MAX_GOAL, WHOLE_PROJECT_STAGE } from "@/lib/campaign-options";
import { isCurrency } from "@/lib/currencies";

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

class Refusal extends Error {}

async function creatorViewer(): Promise<Viewer & { creatorId: number }> {
  const viewer = await getViewer();
  if (!viewer || viewer.creatorId == null) throw new Refusal("Sign in with your creator account to do that.");
  return viewer as Viewer & { creatorId: number };
}

/** A milestone the signed-in creator owns, or a refusal. */
async function ownMilestone(viewer: { creatorId: number }, milestoneId: number): Promise<MilestoneRow> {
  const m = await get<MilestoneRow & { creator_id: number }>(
    "SELECT m.*, c.creator_id FROM milestones m JOIN campaigns c ON c.id = m.campaign_id WHERE m.id = ?",
    milestoneId,
  );
  if (!m || m.creator_id !== viewer.creatorId) throw new Refusal("That stage isn't one of yours.");
  return m;
}

async function guarded(fn: () => Promise<ActionState> | ActionState): Promise<ActionState> {
  try {
    return await fn();
  } catch (error) {
    if (error instanceof Refusal) return { error: error.message };
    throw error;
  }
}

function refreshCreator() {
  revalidatePath("/", "layout");
}

export async function saveStageDraft(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const m = await ownMilestone(viewer, Number(formData.get("milestone")));
    if (m.state !== "current") return { error: "Only a stage in progress can be edited." };
    const note = text(formData.get("note")).slice(0, 600);
    await run("UPDATE milestones SET evidence_note = ? WHERE id = ?", note, m.id);
    refreshCreator();
    return { ok: true, message: "Draft saved." };
  });
}

/** One photo, or the receipt, for a stage. */
export async function addEvidence(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const { id } = await ownMilestone(viewer, Number(formData.get("milestone")));
    const kind = formData.get("kind") === "receipt" ? "receipt" : "photo";
    const caption = text(formData.get("caption")).slice(0, 80);
    const file = await readProof(formData.get("file"), kind);
    const fieldErrors: Record<string, string> = {};
    if (!file) fieldErrors.file = kind === "receipt" ? "That file couldn't be used. Choose a picture, or a PDF smaller than 4 MB." : "That photo couldn't be used. Choose another.";
    if (caption.length < 3) fieldErrors.caption = kind === "receipt" ? "Say what it is, e.g. “Materials receipt”." : "Say what it shows, e.g. “Pit 16, after”.";
    if (!file || fieldErrors.caption) return { fieldErrors };

    let path: string;
    try {
      path = await storeFile(`evidence/${id}`, file.bytes, file.type);
    } catch (error) {
      await reportError(error, { milestone: id });
      return { error: "We couldn't save that file. Try again in a minute." };
    }
    // The file goes first and the stage is read afresh, so two tabs can't go over the limit or add to a stage that has just been submitted.
    let saved = false;
    try {
      const refused = await tx(async () => {
        const m = (await get<MilestoneRow>("SELECT * FROM milestones WHERE id = ?", id))!;
        if ((await evidenceAccess(m)) === "none") return "This stage isn't taking evidence right now.";
        if (kind === "receipt") {
          if (m.evidence_document) return "This stage already has a receipt.";
          await run("UPDATE milestones SET evidence_document = ?, evidence_document_path = ? WHERE id = ?", caption, path, id);
          return null;
        }
        const photos = storedPhotos(m);
        if (photos.length >= EVIDENCE_PHOTOS) return `A stage takes up to ${EVIDENCE_PHOTOS} photos.`;
        await run("UPDATE milestones SET evidence = ? WHERE id = ?", JSON.stringify([...photos, { caption, path, at: Date.now() }]), id);
        return null;
      });
      if (refused) return { error: refused };
      saved = true;
    } finally {
      if (!saved) await removeFile(path);
    }
    refreshCreator();
    return { ok: true };
  });
}

/** Take back a photo (`photo` is its id) or, without one, the receipt. Only before the stage is submitted. */
export async function removeEvidence(formData: FormData): Promise<void> {
  const viewer = await creatorViewer();
  const { id } = await ownMilestone(viewer, Number(formData.get("milestone")));
  const photo = text(formData.get("photo"));
  const gone = await tx(async () => {
    const m = (await get<MilestoneRow>("SELECT * FROM milestones WHERE id = ?", id))!;
    if ((await evidenceAccess(m)) !== "edit") return null;
    if (!photo) {
      await run("UPDATE milestones SET evidence_document = NULL, evidence_document_path = NULL WHERE id = ?", id);
      return m.evidence_document_path;
    }
    const photos = storedPhotos(m);
    const taken = photos.find((p, i) => photoId(p, i) === photo);
    await run("UPDATE milestones SET evidence = ? WHERE id = ?", JSON.stringify(photos.filter((p) => p !== taken)), id);
    return typeof taken === "object" ? taken.path : null;
  });
  await removeFile(gone);
  refreshCreator();
}

/** Put the stage in front of donors: the 72-hour dispute window opens now. */
export async function submitStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const m = await ownMilestone(viewer, Number(formData.get("milestone")));
    if (m.state !== "current") return { error: "This stage has already been submitted." };
    const note = text(formData.get("note")) || m.evidence_note;
    if (note.length < 20) return { fieldErrors: { note: "Write donors a note of at least a sentence about what was done." } };
    // Demo records have captions with no photo behind them.
    if (!storedPhotos(m).some((photo) => typeof photo === "object")) return { error: "Add at least one photo of the finished work before submitting." };
    const c = (await campaignById(m.campaign_id))!;
    const now = Date.now();
    await tx(async () => {
      await run(
        "UPDATE milestones SET state = 'submitted', evidence_note = ?, submitted_at = ?, window_ends_at = ? WHERE id = ?",
        note.slice(0, 600),
        now,
        now + REVIEW_WINDOW,
        m.id,
      );
      await run(
        "INSERT INTO updates (campaign_id, title, body, created_at) VALUES (?, ?, ?, ?)",
        c.id,
        `${m.label} evidence submitted`,
        `Stage ${stageNumber(m.position)} is up for review. ${note.slice(0, 280)} The dispute window closes in 72 hours; ${usd(m.amount)} releases if nobody objects.`,
        now,
      );
    });
    refreshCreator();
    after(() => notifyStageSubmitted(m.id));
    return { ok: true, message: `Submitted. ${c.backers} donors can now review it for 72 hours.` };
  });
}

/** Pull a submission back to draft; its reviews and any open case are cleared. */
export async function withdrawStage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const m = await ownMilestone(viewer, Number(formData.get("milestone")));
    if (m.state !== "submitted") return { error: "Only a submitted stage can be withdrawn." };
    const now = Date.now();
    await tx(async () => {
      await run("UPDATE milestones SET state = 'current', submitted_at = NULL, window_ends_at = NULL, held_by = NULL, held_at = NULL WHERE id = ?", m.id);
      await run("DELETE FROM milestone_reviews WHERE milestone_id = ?", m.id);
      await run(
        `UPDATE disputes SET status = 'withdrawn', decided_at = ?, reason = 'The creator withdrew the submission.' WHERE milestone_id = ? AND ${OPEN_DISPUTE}`,
        now,
        m.id,
      );
      await run(
        "INSERT INTO updates (campaign_id, title, body, created_at) VALUES (?, ?, ?, ?)",
        m.campaign_id,
        `${m.label} submission withdrawn`,
        `We've withdrawn stage ${stageNumber(m.position)} to add more evidence. It goes back up for review when it's ready, nothing has moved from escrow.`,
        now,
      );
    });
    refreshCreator();
    return { ok: true, message: "Withdrawn. The stage is back in draft and donors have been told." };
  });
}

export async function respondToDispute(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const response = text(formData.get("response"));
    if (response.length < 20) return { fieldErrors: { response: "Answer what the donors raised, at least a sentence." } };
    const d = await get<{ id: number; milestone_id: number; status: string }>(
      `SELECT id, milestone_id, status FROM disputes WHERE id = ? AND ${OPEN_DISPUTE}`,
      Number(formData.get("dispute")),
    );
    if (!d) return { error: "That case has already been decided." };
    await ownMilestone(viewer, d.milestone_id);
    await run(
      "UPDATE disputes SET creator_response = ?, creator_response_at = ?, status = 'in_review' WHERE id = ?",
      response.slice(0, 2000),
      Date.now(),
      d.id,
    );
    refreshCreator();
    return { ok: true, message: "Response sent. The moderator and the disputing donors can see it." };
  });
}

async function activeCampaignId(viewer: { creatorId: number }): Promise<number | null> {
  const chosen = (await cookies()).get(ACTIVE_CAMPAIGN_COOKIE)?.value;
  const rows = await all<{ id: number; slug: string; status: string }>(
    "SELECT id, slug, status FROM campaigns WHERE creator_id = ? ORDER BY created_at DESC",
    viewer.creatorId,
  );
  return (rows.find((c) => c.slug === chosen) ?? rows.find((c) => c.status === "live") ?? rows[0])?.id ?? null;
}

export async function postUpdate(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const title = text(formData.get("title"));
    const body = text(formData.get("body"));
    const fieldErrors: Record<string, string> = {};
    if (title.length < 3 || title.length > 120) fieldErrors.title = "Give the update a title (3–120 characters).";
    if (body.length < 10 || body.length > 4000) fieldErrors.body = "Write the update (10–4,000 characters).";
    if (Object.keys(fieldErrors).length) return { fieldErrors };
    const campaignId = await activeCampaignId(viewer);
    if (!campaignId) return { error: "Create a campaign before posting updates." };
    await run("INSERT INTO updates (campaign_id, title, body, created_at) VALUES (?, ?, ?, ?)", campaignId, title, body, Date.now());
    refreshCreator();
    return { ok: true, message: "Published. Every donor on this campaign can now read it." };
  });
}

export async function updateStudio(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const name = text(formData.get("name"));
    const location = text(formData.get("location"));
    const bio = text(formData.get("bio"));
    const fieldErrors: Record<string, string> = {};
    const uploads: Partial<Record<"profile" | "cover", File>> = {};
    if (name.length < 2 || name.length > 80) fieldErrors.name = "Use between 2 and 80 characters.";
    if (location.length < 2 || location.length > 80) fieldErrors.location = "Where the work happens, e.g. “Kano, Nigeria”.";
    if (bio.length > 600) fieldErrors.bio = "Keep it under 600 characters.";
    for (const [field, kind] of [["profileImage", "profile"], ["coverImage", "cover"]] as const) {
      const file = formData.get(field);
      if (!(file instanceof File) || file.size === 0) continue;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
        fieldErrors[field] = "Choose a JPG, PNG or WebP image.";
      } else if (file.size > 2 * 1024 * 1024) {
        fieldErrors[field] = "Image must be 2 MB or smaller.";
      } else {
        uploads[kind] = file;
      }
    }
    const existingImages = await get<{ profile_image_path: string | null; cover_image_path: string | null }>(
      "SELECT profile_image_path, cover_image_path FROM creators WHERE id = ?",
      viewer.creatorId,
    );
    if (!uploads.profile && !existingImages?.profile_image_path) {
      fieldErrors.profileImage = "Add a profile picture to complete your public profile.";
    }
    if (!uploads.cover && !existingImages?.cover_image_path) {
      fieldErrors.coverImage = "Add a cover picture to complete your public profile.";
    }
    if (Object.keys(fieldErrors).length) return { fieldErrors };
    // Upload first; the replaced files are deleted only once the row points at the new ones.
    const store = async (file?: File) => (file ? storeFile(`creators/${viewer.creatorId}`, Buffer.from(await file.arrayBuffer()), file.type) : null);
    const [profilePath, coverPath] = [await store(uploads.profile), await store(uploads.cover)];
    await run(
      "UPDATE creators SET name = ?, initials = ?, location = ?, bio = ?, profile_image_path = COALESCE(?, profile_image_path), cover_image_path = COALESCE(?, cover_image_path) WHERE id = ?",
      name, initialsOf(name), location, bio, profilePath, coverPath, viewer.creatorId,
    );
    if (profilePath) await removeFile(existingImages?.profile_image_path ?? null);
    if (coverPath) await removeFile(existingImages?.cover_image_path ?? null);
    refreshCreator();
    return { ok: true, message: "Studio profile saved." };
  });
}

export async function saveCreatorProfileImage(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const kind = formData.get("kind");
    if (kind !== "profile" && kind !== "cover") return { error: "Choose a profile or cover picture." };
    const file = formData.get("image");
    if (!(file instanceof File) || file.size === 0) return { fieldErrors: { image: "Choose an image to upload." } };
    if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
      return { fieldErrors: { image: "Choose a JPG, PNG or WebP image." } };
    }
    if (file.size > 2 * 1024 * 1024) return { fieldErrors: { image: "Image must be 2 MB or smaller." } };
    const column = kind === "profile" ? "profile_image_path" : "cover_image_path";
    const previous = await get<{ path: string | null }>(`SELECT ${column} AS path FROM creators WHERE id = ?`, viewer.creatorId);
    const pathname = await storeFile(`creators/${viewer.creatorId}`, Buffer.from(await file.arrayBuffer()), file.type);
    await run(`UPDATE creators SET ${column} = ? WHERE id = ?`, pathname, viewer.creatorId);
    await removeFile(previous?.path ?? null);
    revalidatePath(`/creators/${viewer.creatorId}`);
    revalidatePath("/creator/settings");
    return { ok: true, message: kind === "profile" ? "Profile picture updated." : "Cover picture updated." };
  });
}

export async function saveCreatorLocation(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const location = text(formData.get("location"));
    if (location.length < 2 || location.length > 80) {
      return { fieldErrors: { location: "Enter a location between 2 and 80 characters." } };
    }
    await run("UPDATE creators SET location = ? WHERE id = ?", location, viewer.creatorId);
    revalidatePath(`/creators/${viewer.creatorId}`);
    revalidatePath("/creator/settings");
    return { ok: true, message: "Profile location updated." };
  });
}

export async function addPayoutAccount(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const kind = text(formData.get("kind"));
    const fieldErrors: Record<string, string> = {};
    let accountLabel = "";
    let currency = "";
    let details: Record<string, string>;

    if (kind === "local") {
      const bankName = text(formData.get("bankName"));
      const accountName = text(formData.get("accountName"));
      const accountNumber = text(formData.get("accountNumber"));
      const country = text(formData.get("country"));
      currency = text(formData.get("currency"));
      if (bankName.length < 2 || bankName.length > 100) fieldErrors.bankName = "Enter the bank name.";
      if (accountName.length < 2 || accountName.length > 100) fieldErrors.accountName = "Enter the account holder name.";
      if (!/^[a-zA-Z0-9 -]{6,34}$/.test(accountNumber)) fieldErrors.accountNumber = "Enter a valid account number.";
      if (country.length < 2 || country.length > 80) fieldErrors.country = "Enter the account country.";
      if (!CAMPAIGN_CURRENCIES.includes(currency)) fieldErrors.currency = "Choose a supported currency.";
      details = { kind, bankName, accountName, accountNumber, country, currency };
      accountLabel = `Bank transfer · ${bankName} · ending ${accountNumber.slice(-4)}`;
    } else if (kind === "crypto") {
      const asset = text(formData.get("asset")).toUpperCase();
      const network = text(formData.get("network"));
      const walletAddress = text(formData.get("walletAddress"));
      if (!/^[A-Z0-9]{2,12}$/.test(asset)) fieldErrors.asset = "Enter a valid coin or token symbol, e.g. USDC.";
      if (network.length < 2 || network.length > 60) fieldErrors.network = "Enter the blockchain network.";
      if (walletAddress.length < 12 || walletAddress.length > 160 || /\s/.test(walletAddress)) fieldErrors.walletAddress = "Enter a valid wallet address.";
      currency = asset;
      details = { kind, asset, network, walletAddress };
      accountLabel = `Crypto · ${asset} · ${network} · ${walletAddress.slice(0, 6)}…${walletAddress.slice(-4)}`;
    } else {
      return { fieldErrors: { kind: "Choose a payout method." } };
    }

    if (Object.keys(fieldErrors).length) return { fieldErrors };
    const result = await run(
      "UPDATE creators SET payout_account = ?, payout_details = ?, payout_currency = ?, kyc_status = CASE WHEN kyc_status = 'verified' THEN 'stale' ELSE kyc_status END, kyc_verified_at = CASE WHEN kyc_status = 'verified' THEN NULL ELSE kyc_verified_at END WHERE id = ? AND payout_account IS NULL",
      accountLabel,
      // Account numbers and wallet addresses are stored encrypted; the label above is the only readable copy.
      seal(JSON.stringify(details)),
      currency,
      viewer.creatorId,
    );
    if (!result.changes) return { error: "A payout account is already on file. Contact support to change it." };
    refreshCreator();
    return { ok: true, message: "Payout account saved. Submit identity documents so we can verify it before releases." };
  });
}

export async function switchCampaign(formData: FormData): Promise<void> {
  const viewer = await creatorViewer();
  const slug = text(formData.get("slug"));
  if (!await get("SELECT 1 FROM campaigns WHERE slug = ? AND creator_id = ?", slug, viewer.creatorId)) return;
  (await cookies()).set(ACTIVE_CAMPAIGN_COOKIE, slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  refreshCreator();
}

/**
 * Identity documents. The browser uploads each file straight to the private
 * Blob store (/api/identity-upload); this action receives only their paths,
 * checks each is a real file in the creator's own folder, and puts the check in
 * front of a moderator, who opens the files from the identity queue.
 */
export async function submitIdentityDocuments(_prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(async () => {
    const viewer = await creatorViewer();
    const creator = (await get<{ kyc_status: string }>("SELECT kyc_status FROM creators WHERE id = ?", viewer.creatorId))!;
    if (creator.kyc_status === "verified") return { ok: true, message: "You're already verified." };

    const folder = identityFolder(viewer.creatorId);
    const items = [];
    for (const doc of IDENTITY_DOCUMENTS) {
      const pathname = text(formData.get(doc.key));
      if (!pathname.startsWith(folder) || pathname.includes("..")) return { error: `Upload your ${doc.label.toLowerCase()} first.` };
      const file = await head(pathname).catch(() => null);
      if (!file || !IDENTITY_FILE_TYPES.includes(file.contentType) || file.size > IDENTITY_MAX_BYTES) {
        return { error: `Your ${doc.label.toLowerCase()} didn't upload. Choose it again.` };
      }
      items.push({
        label: doc.label,
        meta: doc.meta,
        submitted: true,
        pathname,
        contentType: file.contentType,
        size: file.size,
        name: text(formData.get(`${doc.key}Name`)).slice(0, 120) || doc.label,
      });
    }

    const open = await get<{ id: number; documents: string }>(
      "SELECT id, documents FROM identity_checks WHERE creator_id = ? AND status IN ('incomplete', 'ready', 'resubmitted')",
      viewer.creatorId,
    );
    const documents = JSON.stringify(items);
    // No automated screening runs yet; a moderator reviews the files themselves.
    const checks = JSON.stringify([
      { label: "Review the files by hand", variant: "outline" },
      ...(creator.kyc_status === "rejected" || creator.kyc_status === "stale"
        ? [{ label: creator.kyc_status === "rejected" ? "Resubmitted after rejection" : "Re-verification", variant: "outline" }]
        : []),
    ]);
    const status = creator.kyc_status === "rejected" ? "resubmitted" : "ready";
    await tx(async () => {
      if (open) {
        await run("UPDATE identity_checks SET status = ?, documents = ?, checks = ?, submitted_at = ? WHERE id = ?", status, documents, checks, Date.now(), open.id);
      } else {
        await run(
          "INSERT INTO identity_checks (creator_id, status, documents, checks, submitted_at) VALUES (?, ?, ?, ?, ?)",
          viewer.creatorId,
          status,
          documents,
          checks,
          Date.now(),
        );
      }
      if (creator.kyc_status !== "stale") await run("UPDATE creators SET kyc_status = 'pending' WHERE id = ?", viewer.creatorId);
    });
    // Files from the submission these replace aren't needed any more.
    if (open) {
      const kept = new Set(items.map((i) => i.pathname));
      for (const old of JSON.parse(open.documents) as { pathname?: string }[]) {
        if (old.pathname && !kept.has(old.pathname)) await removeFile(old.pathname);
      }
    }
    refreshCreator();
    return { ok: true, message: "Documents submitted. A moderator usually decides within two working days." };
  });
}

/** A verified creator can publish a draft straight away. */
export async function publishCampaign(formData: FormData): Promise<void> {
  const viewer = await creatorViewer();
  const c = await get<{ id: number; creator_id: number }>("SELECT id, creator_id FROM campaigns WHERE slug = ?", text(formData.get("slug")));
  if (!c || c.creator_id !== viewer.creatorId) return;
  const kyc = (await get<{ kyc_status: string; barred_at: number | null; payout_account: string | null }>("SELECT kyc_status, barred_at, payout_account FROM creators WHERE id = ?", viewer.creatorId))!;
  if (kyc.kyc_status !== "verified" || !kyc.payout_account || kyc.barred_at) return;
  await launchCampaign(c.id);
  refreshCreator();
}

async function slugify(title: string): Promise<string> {
  const base = title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .slice(0, 60)
    .replace(/-$/, "") || "campaign";
  let slug = base;
  for (let i = 2; await get("SELECT 1 FROM campaigns WHERE slug = ?", slug); i++) slug = `${base}-${i}`;
  return slug;
}

export async function createCampaign(prev: ActionState, formData: FormData): Promise<ActionState> {
  return guarded(() => createCampaignUnguarded(prev, formData));
}

export async function saveCampaignWizardProgress(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer || (viewer.role === "admin" && viewer.creatorId == null)) return { error: "Sign in with a creator account to save this campaign." };
  const raw = formData.get("draft");
  if (typeof raw !== "string" || raw.length > 1_500_000) return { error: "This draft is too large to save. Choose a smaller image." };

  let parsed: Partial<CampaignWizardDraft>;
  try {
    parsed = JSON.parse(raw) as Partial<CampaignWizardDraft>;
  } catch {
    return { error: "This draft could not be read. Try saving again." };
  }
  if (![1, 2, 3, 4].includes(parsed.step as number)) return { error: "This draft has an invalid step. Refresh and try again." };
  const strings = [parsed.title, parsed.category, parsed.location, parsed.summary, parsed.imageData, parsed.imageFileName, parsed.goal, parsed.currency, parsed.duration];
  if (strings.some((value) => typeof value !== "string")) return { error: "This draft is incomplete. Refresh and try again." };
  if (parsed.imageData && !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(parsed.imageData)) {
    return { error: "The campaign image could not be saved. Choose it again." };
  }
  if (parsed.imageData && (parsed.imageData.length > 1_200_000 || Math.floor((parsed.imageData.length - "data:image/jpeg;base64,".length) * 3 / 4) > 850 * 1024)) {
    return { error: "This draft image is too large. Choose a smaller image." };
  }
  if (!Array.isArray(parsed.milestones) || parsed.milestones.length > 10 || parsed.milestones.some((m) =>
    !m || typeof m.label !== "string" || typeof m.amount !== "string" || typeof m.note !== "string"
  )) return { error: "The stage details could not be saved. Refresh and try again." };

  const draft: CampaignWizardDraft = {
    step: parsed.step as CampaignWizardDraft["step"],
    title: parsed.title!.slice(0, 120),
    category: parsed.category!.slice(0, 80),
    location: parsed.location!.slice(0, 80),
    summary: parsed.summary!.slice(0, 600),
    imageData: parsed.imageData!.slice(0, 1_200_000),
    imageFileName: parsed.imageFileName!.slice(0, 255),
    goal: parsed.goal!.slice(0, 20),
    currency: parsed.currency!.slice(0, 8),
    duration: parsed.duration!.slice(0, 3),
    // Drafts saved before this was a choice don't carry it.
    escrow: parsed.escrow !== false,
    milestones: parsed.milestones.map((m) => ({
      label: m.label.slice(0, 80),
      amount: m.amount.slice(0, 20),
      note: m.note.slice(0, 600),
    })),
  };
  await run(
    "INSERT INTO campaign_drafts (user_id, data, updated_at) VALUES (?, ?, ?) ON CONFLICT (user_id) DO UPDATE SET data = EXCLUDED.data, updated_at = EXCLUDED.updated_at",
    viewer.id,
    JSON.stringify(draft),
    Date.now(),
  );
  return { ok: true, message: "Progress saved. You can return to this page to continue." };
}

async function createCampaignUnguarded(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const viewer = await getViewer();
  if (!viewer) return { error: "Sign in or create an account to save your campaign." };
  if (viewer.role === "admin" && viewer.creatorId == null) return { error: "Staff accounts can't run campaigns." };

  const title = text(formData.get("title"));
  const category = text(formData.get("category"));
  const location = text(formData.get("location"));
  const summary = text(formData.get("summary"));
  const imageData = text(formData.get("imageData"));
  const goal = Math.round(Number(formData.get("goal")));
  const currency = text(formData.get("currency"));
  const duration = Math.round(Number(formData.get("duration")));
  // Escrow unless the form clearly says otherwise.
  const escrow = formData.get("escrow") !== "off";
  let milestones: { label: string; amount: number; note: string }[] = [];
  try {
    milestones = (JSON.parse(text(formData.get("milestones"))) as { label: string; amount: string | number; note: string }[])
      .map((m) => ({
        label: String(m.label ?? "").trim().slice(0, 80),
        amount: Math.round(Number(m.amount)),
        note: String(m.note ?? "").trim().slice(0, 600),
      }))
      // A row left completely blank is not a stage.
      .filter((m) => m.label || m.amount || m.note);
  } catch {
    return { error: "The milestones couldn't be read. Try again." };
  }

  const problems: string[] = [];
  if (!imageData) {
    problems.push("a campaign image");
  } else {
    const encodedImage = imageData.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
    const imageSize = encodedImage ? Math.floor((encodedImage.length * 3) / 4) : Infinity;
    if (!encodedImage || imageSize > 850 * 1024) problems.push("a valid campaign image under 850 KB");
  }
  if (title.length < 6 || title.length > 120) problems.push("a title of 6–120 characters");
  if (!CAMPAIGN_CATEGORIES.includes(category)) problems.push("a category");
  if (location.length < 2) problems.push("a location");
  if (summary.length < 20) problems.push("a summary of at least a sentence");
  if (!(goal > 0 && goal <= MAX_GOAL)) problems.push("a funding goal");
  // Which currency the amounts were typed in. The form has turned them into dollars.
  if (!isCurrency(currency)) problems.push("a currency");
  if (!(duration >= 7 && duration <= 90)) problems.push("a funding period of 7–90 days");
  if (escrow && (milestones.length > 10 || milestones.some((m) => m.label.length < 2 || !(m.amount > 0)))) {
    problems.push("at most 10 stages, each with a name and an amount");
  }
  if (escrow && milestones.length > 0 && milestones.reduce((sum, milestone) => sum + milestone.amount, 0) !== goal) {
    problems.push("stage amounts that add up exactly to the funding goal");
  }
  if (problems.length) return { error: `Add ${problems.join(", ")} before saving.` };
  // Stages are optional: without any, the whole goal is held as one stage
  // and released once the creator shows the project is done. Without escrow
  // nothing is held, so there are none at all.
  if (!escrow) milestones = [];
  else if (milestones.length === 0) {
    milestones = [{ label: WHOLE_PROJECT_STAGE, amount: goal, note: "The finished project, shown with photographs and receipts." }];
  }

  const now = Date.now();
  const slug = await slugify(title);
  // The image goes to Blob storage before the transaction; only its pathname is saved.
  const imagePath = imageData ? await storeDataUrl(`campaigns/${viewer.id}`, imageData) : null;
  const creatorId = await tx(async () => {
    let id = viewer.creatorId;
    if (id == null) {
      // A donor starting a campaign gets a creator profile, as the sign-up screen promises.
      const user = (await get<{ name: string; country: string }>("SELECT name, country FROM users WHERE id = ?", viewer.id))!;
      id = (await run(
        "INSERT INTO creators (owner_user_id, name, initials, location, country, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
        viewer.id,
        user.name,
        initialsOf(user.name),
        location,
        user.country,
        now,
      )).lastId;
      await run("UPDATE users SET role = 'creator' WHERE id = ?", viewer.id);
    }
    const creator = (await get<{ barred_at: number | null }>("SELECT barred_at FROM creators WHERE id = ?", id))!;
    if (creator.barred_at) throw new Refusal("This creator account is barred from publishing campaigns.");
    const campaignId = (await run(
      `INSERT INTO campaigns (slug, creator_id, title, short_title, category, location, summary, summary_short, story,
         hero_caption, image_path, escrow, currency, goal, status, duration_days, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, ?) RETURNING id`,
      slug,
      id,
      title,
      title.length > 28 ? `${title.slice(0, 26).trimEnd()}…` : title,
      category,
      location,
      summary,
      summary.length > 140 ? `${summary.slice(0, 138).trimEnd()}…` : summary,
      JSON.stringify([summary]),
      category,
      imagePath,
      escrow ? 1 : 0,
      currency,
      goal,
      duration,
      now,
    )).lastId;
    for (const [i, m] of milestones.entries()) {
      await run(
        "INSERT INTO milestones (campaign_id, position, label, description, terms, amount, state) VALUES (?, ?, ?, ?, ?, ?, 'pending')",
        campaignId,
        i + 1,
        m.label,
        m.note || m.label,
        m.note || `${m.label}, evidenced with photographs and a receipt.`,
        m.amount,
      );
    }
    // Every campaign starts with three plain tiers; the creator can rename them later.
    const tiers = [
      [25, "Supporter, an update at every stage"],
      [100, "Backer, your name on the thank-you page"],
      [500, "Patron, a thank-you from the studio"],
    ] as const;
    for (const [i, [amount, label]] of tiers.entries()) {
      await run("INSERT INTO tiers (campaign_id, position, amount, label) VALUES (?, ?, ?, ?)", campaignId, i + 1, amount, label);
    }
    await run("DELETE FROM campaign_drafts WHERE user_id = ?", viewer.id);
    return id;
  });

  const kyc = (await get<{ kyc_status: string }>("SELECT kyc_status FROM creators WHERE id = ?", creatorId))!.kyc_status;
  (await cookies()).set(ACTIVE_CAMPAIGN_COOKIE, slug, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  revalidatePath("/", "layout");
  return {
    ok: true,
    message:
      kyc === "verified"
        ? "Saved as a draft. You're verified, so you can publish it from your dashboard whenever you're ready."
        : "Saved as a draft. It publishes once a moderator verifies your identity, submit your documents from the dashboard.",
    link: "/creator",
  };
}

/** Used by <form action> buttons that don't need a result. */
export async function redirectToCreator(): Promise<void> {
  redirect("/creator");
}
