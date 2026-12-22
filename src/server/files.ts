import "server-only";
import { randomUUID } from "node:crypto";
import { del, get, put } from "@vercel/blob";

/**
 * Uploaded files live in a private Vercel Blob store, not in Postgres:
 * oneraise-files for Production, oneraise-files-dev for Preview and
 * Development (BLOB_READ_WRITE_TOKEN picks the store). The database keeps only
 * each file's pathname.
 *
 * Nothing in the store has a public URL. Campaign and creator images are
 * streamed by /campaign-image and /creator-image, donors' profile pictures by
 * /donor-image, the photos and receipts behind a stage by /stage-proof, and
 * identity documents only to admins. Every pathname is new, so campaign and
 * creator image URLs carry it as a version and can be cached for good.
 */

const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "application/pdf": "pdf" };

export const isAllowedType = (type: string) => type in TYPES;

/** Store bytes under `folder/<uuid>.<ext>` and return the pathname. */
export async function storeFile(folder: string, bytes: Buffer, contentType: string): Promise<string> {
  const ext = TYPES[contentType];
  if (!ext) throw new Error(`Unsupported file type: ${contentType}`);
  const blob = await put(`${folder}/${randomUUID()}.${ext}`, bytes, { access: "private", contentType, addRandomSuffix: false });
  return blob.pathname;
}

/** Same as storeFile, from a `data:<type>;base64,…` URL. */
export async function storeDataUrl(folder: string, dataUrl: string): Promise<string> {
  const match = dataUrl.match(/^data:([a-z]+\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) throw new Error("Not a base64 data URL.");
  return storeFile(folder, Buffer.from(match[2], "base64"), match[1]);
}

/** Remove a file that's been replaced. A failure only leaves an orphan, so it never fails the caller. */
export async function removeFile(pathname: string | null): Promise<void> {
  if (!pathname) return;
  await del(pathname).catch((error) => console.error("Blob delete failed", pathname, error));
}

const CACHE = {
  // Identity documents and receipts.
  never: "private, no-store",
  // Donors' pictures and stage photos: only in the browser that asked, so removing one doesn't leave it out there for long.
  day: "private, max-age=86400",
  // Campaign and creator images: their URL changes whenever the image does.
  forever: "public, max-age=31536000, immutable",
};

/** The file as a response, or null when it's gone. */
export async function fileResponse(pathname: string, { cache = "never", download }: { cache?: keyof typeof CACHE; download?: string } = {}) {
  const file = await get(pathname, { access: "private" });
  if (!file || file.statusCode !== 200) return null;
  return new Response(file.stream, {
    headers: {
      "Content-Type": file.blob.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": CACHE[cache],
      ...(download && { "Content-Disposition": `inline; filename="${download.replace(/[^\w.-]/g, "_")}"` }),
    },
  });
}

/** Where a campaign's own picture is served, or null when it has none. */
export const campaignImageUrl = (c: { slug: string; image_path: string | null }) =>
  versioned(`/campaign-image/${encodeURIComponent(c.slug)}`, c.image_path);

/** `/campaign-image/slug` + a version taken from the pathname, so a new image is a new URL. */
export function versioned(url: string, pathname: string | null): string | null {
  if (!pathname) return null;
  const version = pathname.split("/").pop()!.split(".")[0].slice(0, 8);
  return `${url}?v=${version}`;
}
