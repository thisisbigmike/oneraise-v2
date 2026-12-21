import { get } from "@/server/db";
import { fileResponse } from "@/server/files";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id: rawId, kind } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1 || !["profile", "cover"].includes(kind)) {
    return new Response(null, { status: 404 });
  }
  const prefix = kind === "profile" ? "profile_image" : "cover_image";
  const row = await get<{ path: string | null; data: string | null }>(`SELECT ${prefix}_path AS path, ${prefix}_data AS data FROM creators WHERE id = ?`, id);
  if (row?.path) return (await fileResponse(row.path, { cacheForever: true })) ?? new Response(null, { status: 404 });
  // Until startup has moved it to Blob storage (db.ts), an older image may still be in the row.
  const match = row?.data?.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(match[2], "base64")), {
    headers: { "Content-Type": `image/${match[1]}`, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
