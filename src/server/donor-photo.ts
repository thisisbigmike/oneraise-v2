import "server-only";
import { get, run } from "./db";
import { removeFile, storeFile } from "./files";
import { PHOTO_MAX_BYTES } from "@/lib/donor-photo";

/**
 * Donors' profile pictures. The file sits in the private store under a random
 * name, and that name is its address (/donor-image/<name>), so a picture only
 * opens for someone a page chose to show it to. Pages never show it for a
 * donor who hid their name (PUBLIC_DONOR in domain.ts).
 */

/** Small enough to keep, and a JPEG: they all open with these three bytes. */
export const isPhoto = (bytes: Buffer) => bytes.length <= PHOTO_MAX_BYTES && bytes.subarray(0, 3).toString("hex") === "ffd8ff";

/** What a form's `photo` field asks for. */
export type PhotoField = { kind: "keep" } | { kind: "remove" } | { kind: "new"; bytes: Buffer } | { kind: "invalid" };

export function readPhoto(value: FormDataEntryValue | null): PhotoField {
  if (value === null || value === "") return { kind: "keep" };
  if (value === "remove") return { kind: "remove" };
  const encoded = typeof value === "string" ? value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1] : undefined;
  const bytes = Buffer.from(encoded ?? "", "base64");
  // The browser sends a small JPEG (src/lib/image-file.ts).
  return isPhoto(bytes) ? { kind: "new", bytes } : { kind: "invalid" };
}

/**
 * Saves a donor's picture, or takes it away with null, and deletes the file it
 * replaces. Once it's been taken away, by them or by support, signing in with
 * Google doesn't bring one back.
 */
export async function setDonorPhoto(userId: number, bytes: Buffer | null): Promise<void> {
  const path = bytes ? await storeFile("donors", bytes, "image/jpeg") : null;
  const before = await get<{ photo_path: string | null }>("SELECT photo_path FROM users WHERE id = ?", userId);
  await run("UPDATE users SET photo_path = ?, photo_declined = ? WHERE id = ?", path, path ? 0 : 1, userId);
  await removeFile(before?.photo_path ?? null);
}

/** Whether signing in with Google should give this account its Google picture: a donor with none, who hasn't taken one away. */
export async function wantsGooglePicture(userId: number): Promise<boolean> {
  return (await get("SELECT 1 FROM users WHERE id = ? AND role = 'donor' AND photo_path IS NULL AND photo_declined = 0", userId)) != null;
}

export const donorPhotoUrl = (path: string | null): string | null =>
  path ? `/donor-image/${path.split("/").pop()!.replace(/\.jpg$/, "")}` : null;
