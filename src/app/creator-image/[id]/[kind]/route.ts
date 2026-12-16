import { get } from "@/server/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; kind: string }> },
) {
  const { id: rawId, kind } = await params;
  const id = Number(rawId);
  if (!Number.isSafeInteger(id) || id < 1 || !["profile", "cover"].includes(kind)) {
    return new Response(null, { status: 404 });
  }
  const column = kind === "profile" ? "profile_image_data" : "cover_image_data";
  const row = await get<{ image_data: string | null }>(`SELECT ${column} AS image_data FROM creators WHERE id = ?`, id);
  const match = row?.image_data?.match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/]+={0,2})$/);
  if (!match) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(match[2], "base64")), {
    headers: {
      "Content-Type": `image/${match[1]}`,
      "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
