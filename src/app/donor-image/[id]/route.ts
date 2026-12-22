import { get } from "@/server/db";
import { fileResponse } from "@/server/files";

/** A donor's picture, by its file's random name. The address stops working once the picture is replaced or removed, or the account closes. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const path = `donors/${id}.jpg`;
  if (!/^[0-9a-f-]{36}$/.test(id) || !(await get("SELECT 1 FROM users WHERE photo_path = ?", path))) {
    return new Response(null, { status: 404 });
  }
  return (await fileResponse(path, { cache: "day" })) ?? new Response(null, { status: 404 });
}
