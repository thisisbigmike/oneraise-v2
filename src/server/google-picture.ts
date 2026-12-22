import "server-only";
import { isPhoto } from "./donor-photo";
import { PHOTO_SIDE } from "@/lib/donor-photo";

/**
 * The picture on a Google account, which a donor who signs in with Google
 * starts with. We keep a copy rather than Google's address, so visitors'
 * browsers never ask Google for it, and it stays put if it changes there.
 */

/**
 * Where Google serves the picture as a square JPEG of the size we keep. The
 * address comes from Google's own token, but the server still only fetches
 * from Google's picture host.
 */
export function pictureAddress(picture: string | null): string | null {
  if (!picture || !URL.canParse(picture)) return null;
  const url = new URL(picture);
  // GOOGLE_TOKEN_URL lets local browser tests stand in for Google (google.ts); a production build ignores it.
  const standIn = process.env.NODE_ENV !== "production" && process.env.GOOGLE_TOKEN_URL ? new URL(process.env.GOOGLE_TOKEN_URL).origin : null;
  const google = url.protocol === "https:" && url.port === "" && url.hostname.endsWith(".googleusercontent.com");
  if (!google && url.origin !== standIn) return null;
  // Size and format are the last part of the address, "=s96-c", or on older ones a folder in it, "/s96-c/".
  const size = `s${PHOTO_SIDE}-c-rj`;
  if (/\/s\d+(-\w+)*\//.test(url.pathname)) return url.origin + url.pathname.replace(/\/s\d+(-\w+)*\//, `/${size}/`);
  return `${url.origin}${url.pathname.replace(/=[^/=]*$/, "")}=${size}`;
}

/** The picture, or null when there isn't a usable one or Google is slow. Signing in never waits long for it, or fails over it. */
export async function googlePicture(picture: string | null): Promise<Buffer | null> {
  const address = pictureAddress(picture);
  if (!address) return null;
  try {
    const response = await fetch(address, { signal: AbortSignal.timeout(2500), redirect: "error", cache: "no-store" });
    if (!response.ok) return null;
    const bytes = Buffer.from(await response.arrayBuffer());
    return isPhoto(bytes) ? bytes : null;
  } catch {
    return null;
  }
}
