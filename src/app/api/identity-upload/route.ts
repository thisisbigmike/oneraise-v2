import { handleUpload, type HandleUploadBody } from "@vercel/blob/client";
import { getViewer } from "@/server/auth";
import { IDENTITY_FILE_TYPES, IDENTITY_MAX_BYTES, identityFolder } from "@/lib/identity";

/**
 * Issues short-lived tokens so a creator's browser can upload identity
 * documents straight to the private Blob store. Phone photos of documents are
 * often larger than a Vercel Function accepts (4.5 MB), so they don't pass
 * through a server action; submitIdentityDocuments only receives the paths.
 */
export async function POST(request: Request) {
  const viewer = await getViewer();
  if (!viewer?.creatorId) return Response.json({ error: "Sign in with a creator account." }, { status: 401 });
  const folder = identityFolder(viewer.creatorId);
  try {
    const result = await handleUpload({
      body: (await request.json()) as HandleUploadBody,
      request,
      onBeforeGenerateToken: async (pathname) => {
        if (!pathname.startsWith(folder) || pathname.includes("..")) throw new Error("Files go in your own folder.");
        return { allowedContentTypes: IDENTITY_FILE_TYPES, maximumSizeInBytes: IDENTITY_MAX_BYTES, addRandomSuffix: true };
      },
    });
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: (error as Error).message }, { status: 400 });
  }
}
