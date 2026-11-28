/**
 * GET/DELETE /api/integration/guide/assets/[assetId] — un fichier du guide du conseiller (privé).
 * Le droit est revérifié à chaque téléchargement ; rien n'est mis en cache.
 */
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { deleteGuideAsset, readGuideAsset } from "@/modules/integration";
import { requireCurrentGuideEdit, requireCurrentGuideRead } from "@/modules/integration/auth";

type Params = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { assetId } = await params;
    const { churchId, access } = await requireCurrentGuideRead();
    const w = Number(new URL(request.url).searchParams.get("w"));
    const file = await readGuideAsset(churchId, assetId, { editor: access.edit, width: Number.isInteger(w) && w > 0 ? w : undefined });
    if (!file) throw new ApiError(404, "Fichier introuvable");
    const headers: Record<string, string> = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
    if (file.kind === "pdf") {
      const name = `${file.name.replace(/\.pdf$/i, "") || "document"}.pdf`;
      headers["Content-Type"] = "application/pdf";
      // RFC 8187 : ' ( ) * ne sont pas admis tels quels, `encodeURIComponent` les laisse passer.
      const encoded = encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
      headers["Content-Disposition"] = `attachment; filename*=UTF-8''${encoded}`;
    } else {
      headers["Content-Type"] = "image/webp";
    }
    return new Response(new Uint8Array(file.buffer), { headers });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { assetId } = await params;
    const { churchId, session } = await requireCurrentGuideEdit();
    await deleteGuideAsset(churchId, assetId, session.user.id);
    return successResponse({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
