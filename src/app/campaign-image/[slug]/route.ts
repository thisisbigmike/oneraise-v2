import { get } from "@/server/db";
import { fileResponse } from "@/server/files";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const campaign = await get<{ image_path: string | null; image_data: string | null }>(
    "SELECT image_path, image_data FROM campaigns WHERE slug = ?",
    slug,
  );
  if (campaign?.image_path) {
    return (await fileResponse(campaign.image_path, { cacheForever: true })) ?? new Response(null, { status: 404 });
  }
  // Until startup has moved it to Blob storage (db.ts), an older image may still be in the row.
  const encoded = campaign?.image_data?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
  if (!encoded) return new Response(null, { status: 404 });
  return new Response(new Uint8Array(Buffer.from(encoded, "base64")), {
    headers: { "Content-Type": "image/jpeg", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" },
  });
}
