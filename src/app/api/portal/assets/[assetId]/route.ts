import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { deleteAsset, readAsset } from "@/modules/portal";
import { requireCurrentPortalEdit } from "@/modules/portal/auth";

type Params = { params: Promise<{ assetId: string }> };

export async function GET(request: Request, { params }: Params) {
  try {
    const { assetId } = await params;
    const { churchId } = await requireCurrentPortalEdit();
    const w = Number(new URL(request.url).searchParams.get("w"));
    const asset = await readAsset(churchId, assetId, Number.isInteger(w) && w > 0 ? w : undefined);
    if (!asset) throw new ApiError(404, "Image introuvable");
    return new Response(new Uint8Array(asset.buffer), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=60", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Params) {
  try {
    const { assetId } = await params;
    const { churchId, session } = await requireCurrentPortalEdit();
    await deleteAsset(churchId, assetId, session.user.id);
    return successResponse({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
