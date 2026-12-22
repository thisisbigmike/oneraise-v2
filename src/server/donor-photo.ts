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

/** What a form's `photo` field asks for. */
export type PhotoField = { kind: "keep" } | { kind: "remove" } | { kind: "new"; bytes: Buffer } | { kind: "invalid" };

export function readPhoto(value: FormDataEntryValue | null): PhotoField {
  if (value === null || value === "") return { kind: "keep" };
  if (value === "remove") return { kind: "remove" };
  const encoded = typeof value === "string" ? value.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1] : undefined;
  const bytes = Buffer.from(encoded ?? "", "base64");
  // The browser sends a small JPEG (src/lib/image-file.ts). Every JPEG opens with these three bytes.
  if (bytes.length > PHOTO_MAX_BYTES || bytes.subarray(0, 3).toString("hex") !== "ffd8ff") return { kind: "invalid" };
  return { kind: "new", bytes };
}

/** Saves a donor's picture, or takes it away with null, and deletes the file it replaces. */
export async function setDonorPhoto(userId: number, bytes: Buffer | null): Promise<void> {
  const path = bytes ? await storeFile("donors", bytes, "image/jpeg") : null;
  const before = await get<{ photo_path: string | null }>("SELECT photo_path FROM users WHERE id = ?", userId);
  await run("UPDATE users SET photo_path = ? WHERE id = ?", path, userId);
  await removeFile(before?.photo_path ?? null);
}

export const donorPhotoUrl = (path: string | null): string | null =>
  path ? `/donor-image/${path.split("/").pop()!.replace(/\.jpg$/, "")}` : null;
