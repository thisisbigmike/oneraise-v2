import { getViewer } from "@/server/auth";
import { openProof } from "@/server/evidence";
import { fileResponse } from "@/server/files";

/**
 * A photo or receipt a creator attached to a stage. Not found, rather than
 * refused, for anyone it isn't meant for, so an address gives nothing away.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ stage: string; file: string }> }) {
  const { stage, file } = await params;
  const missing = () => new Response(null, { status: 404 });
  if (!/^\d{1,15}$/.test(stage) || !/^[0-9a-f-]{36}$/.test(file)) return missing();
  const proof = await openProof(Number(stage), file, await getViewer());
  if (!proof) return missing();
  const receipt = proof.receipt && `${proof.receipt}.${proof.path.split(".").pop()}`;
  // A receipt is never kept by the browser. A photo is, for a day: its creator can still take it back.
  return (await fileResponse(proof.path, receipt ? { download: receipt } : { cache: "day" })) ?? missing();
}
