import "server-only";
import { get } from "./db";
import { openDisputesByMilestone, type MilestoneRow } from "./domain";
import { EVIDENCE_PHOTO, EVIDENCE_RECEIPT } from "@/lib/evidence";
import type { EvidenceAccess, EvidencePhoto, EvidenceReceipt, Viewer } from "@/lib/view-models";

/**
 * The photos and receipt a creator attaches to show a stage is done.
 *
 * The files sit in the private store and are streamed by /stage-proof, which
 * asks `openProof` who's looking. Photos are public once the stage is
 * submitted. A receipt can carry names, addresses and account numbers, so it
 * opens only for the campaign's donors, its creator and staff.
 */

/** An entry of milestones.evidence. Demo records are a bare caption, with no file behind it. */
export type StoredPhoto = string | { caption: string; path: string; at: number };

export function storedPhotos(m: Pick<MilestoneRow, "evidence">): StoredPhoto[] {
  try {
    const parsed = JSON.parse(m.evidence);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/** `evidence/12/<name>.jpg` is served at `/stage-proof/12/<name>`. */
const nameOf = (path: string) => path.split("/").pop()!.split(".")[0];
const proofUrl = (path: string) => `/stage-proof/${path.split("/")[1]}/${nameOf(path)}`;

export const photoId = (photo: StoredPhoto, index: number) => (typeof photo === "string" ? `demo-${index}` : nameOf(photo.path));

export function photosOf(m: MilestoneRow): EvidencePhoto[] {
  return storedPhotos(m).map((photo, i) => ({
    id: photoId(photo, i),
    caption: typeof photo === "string" ? photo : photo.caption,
    url: typeof photo === "string" ? null : proofUrl(photo.path),
    addedLater: typeof photo !== "string" && m.submitted_at != null && photo.at > m.submitted_at,
  }));
}

/** `mayOpen` is whether this viewer may open it; anyone else sees only its name. */
export function receiptOf(m: MilestoneRow, mayOpen: boolean): EvidenceReceipt | null {
  if (!m.evidence_document) return null;
  const path = m.evidence_document_path;
  return { name: m.evidence_document, url: path && mayOpen ? proofUrl(path) : null, locked: path != null && !mayOpen };
}

/** Whether a stage's evidence is out in the open. A draft isn't, and neither is anything from a campaign that was taken down. */
export const isPublished = (m: Pick<MilestoneRow, "state">, campaignStatus: string) =>
  (m.state === "submitted" || m.state === "released") && campaignStatus !== "taken_down";

/**
 * What the creator can do with a stage's evidence. Once a moderator asks for
 * more they can add, but not take away what donors have already seen.
 */
export async function evidenceAccess(m: Pick<MilestoneRow, "id" | "state">): Promise<EvidenceAccess> {
  if (m.state === "current") return "edit";
  if (m.state !== "submitted") return "none";
  return (await openDisputesByMilestone([m.id])).get(m.id)?.status === "awaiting_creator" ? "add" : "none";
}

/** An uploaded photo or receipt, by what's in it rather than what it claims to be. Null when it can't be used. */
export async function readProof(value: FormDataEntryValue | null, kind: "photo" | "receipt"): Promise<{ bytes: Buffer; type: string } | null> {
  const { maxBytes } = kind === "photo" ? EVIDENCE_PHOTO : EVIDENCE_RECEIPT;
  if (!(value instanceof File) || value.size === 0 || value.size > maxBytes) return null;
  const bytes = Buffer.from(await value.arrayBuffer());
  // The browser sends every picture as a JPEG (src/lib/image-file.ts).
  if (bytes.subarray(0, 3).toString("hex") === "ffd8ff") return { bytes, type: "image/jpeg" };
  if (kind === "receipt" && bytes.subarray(0, 5).toString("latin1") === "%PDF-") return { bytes, type: "application/pdf" };
  return null;
}

/** Staff who judge stages or campaigns. Like every admin page, only with two-factor on. */
const isReviewer = (viewer: Viewer | null) =>
  viewer?.role === "admin" && viewer.twoFactor && (["disputes", "releases", "moderation", "campaigns"] as const).some((area) => viewer.permissions.includes(area));

/** Whether a viewer may open a campaign's receipts, once they're published. */
export async function mayOpenReceipts(viewer: Viewer | null, campaign: { id: number; creator_id: number }): Promise<boolean> {
  if (!viewer) return false;
  if (viewer.creatorId === campaign.creator_id || isReviewer(viewer)) return true;
  return (await get("SELECT 1 FROM pledges WHERE campaign_id = ? AND user_id = ? LIMIT 1", campaign.id, viewer.id)) != null;
}

/** The file behind /stage-proof/<stage>/<name>, or null when it isn't there or isn't this viewer's to see. */
export async function openProof(stage: number, name: string, viewer: Viewer | null): Promise<{ path: string; receipt: string | null } | null> {
  const m = await get<MilestoneRow & { creator_id: number; campaign_status: string }>(
    "SELECT m.*, c.creator_id, c.status AS campaign_status FROM milestones m JOIN campaigns c ON c.id = m.campaign_id WHERE m.id = ?",
    stage,
  );
  if (!m) return null;
  const photo = storedPhotos(m).find((p) => typeof p !== "string" && nameOf(p.path) === name) as Exclude<StoredPhoto, string> | undefined;
  const receipt = !photo && m.evidence_document_path && nameOf(m.evidence_document_path) === name ? m.evidence_document_path : null;
  const file = photo ? { path: photo.path, receipt: null } : receipt ? { path: receipt, receipt: m.evidence_document } : null;
  if (!file) return null;
  if (viewer && (viewer.creatorId === m.creator_id || isReviewer(viewer))) return file;
  if (!isPublished(m, m.campaign_status)) return null;
  return photo || (await mayOpenReceipts(viewer, { id: m.campaign_id, creator_id: m.creator_id })) ? file : null;
}
