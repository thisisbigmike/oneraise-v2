import { clientIp, getViewer } from "@/server/auth";
import { get } from "@/server/db";
import { audit } from "@/server/domain";
import { fileResponse } from "@/server/files";

/** One uploaded identity document, for admins with two-factor only. Every view is in the audit log. */
export async function GET(_request: Request, { params }: { params: Promise<{ checkId: string; doc: string }> }) {
  const viewer = await getViewer();
  if (viewer?.role !== "admin" || !viewer.twoFactor || !viewer.permissions.includes("identity")) return new Response("Staff only, with two-factor on and access to this area.", { status: 403 });
  const { checkId, doc } = await params;
  const check = await get<{ documents: string; name: string }>(
    "SELECT ic.documents, cr.name FROM identity_checks ic JOIN creators cr ON cr.id = ic.creator_id WHERE ic.id = ?",
    Number(checkId),
  );
  const item = check ? (JSON.parse(check.documents) as { label: string; pathname?: string; name?: string }[])[Number(doc)] : undefined;
  if (!check || !item?.pathname) return new Response("No such document.", { status: 404 });
  await audit({ id: viewer.id, name: viewer.name, source: await clientIp() }, "Identity", `${check.name} · ${item.label} opened`, "Viewed from the identity queue.", null);
  return (await fileResponse(item.pathname, { download: item.name ?? item.label })) ?? new Response("The file is missing from storage.", { status: 404 });
}
