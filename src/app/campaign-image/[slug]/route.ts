import { get } from "@/server/db";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const campaign = await get<{ image_data: string | null }>(
    "SELECT image_data FROM campaigns WHERE slug = ?",
    slug,
  );
  const encoded = campaign?.image_data?.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/)?.[1];
  if (!encoded) return new Response(null, { status: 404 });

  const image = new Uint8Array(Buffer.from(encoded, "base64"));
  return new Response(image, {
    headers: {
      "Content-Type": "image/jpeg",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
