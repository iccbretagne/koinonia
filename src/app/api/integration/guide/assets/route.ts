/** GET/POST /api/integration/guide/assets — images et documents PDF du guide, réservés aux rédacteurs. */
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { requireRateLimit, RATE_LIMIT_MUTATION } from "@/lib/rate-limit";
import { PDF_MAX_BYTES } from "@/lib/pdf";
import { listGuideAssets, uploadGuideAsset } from "@/modules/integration";
import { requireCurrentGuideEdit } from "@/modules/integration/auth";

const IMAGE_MAX_BYTES = 8 * 1024 * 1024;

export async function GET() {
  try {
    const { churchId } = await requireCurrentGuideEdit();
    const response = successResponse(await listGuideAssets(churchId));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { churchId, session } = await requireCurrentGuideEdit();
    requireRateLimit(request, { prefix: `guide-asset-upload:${session.user.id}`, ...RATE_LIMIT_MUTATION });
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > PDF_MAX_BYTES + 64 * 1024) throw new ApiError(413, "Fichier trop lourd (10 Mo au plus)");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "Aucun fichier fourni");
    const kind = form.get("kind") === "pdf" ? "pdf" : "image";
    if (kind === "image" && file.size > IMAGE_MAX_BYTES) throw new ApiError(413, "Image trop lourde (8 Mo au plus)");
    const alt = form.get("alt");
    const name = form.get("name");
    return successResponse(
      await uploadGuideAsset(churchId, session.user.id, Buffer.from(await file.arrayBuffer()), {
        kind,
        alt: typeof alt === "string" ? alt : "",
        name: typeof name === "string" && name.trim() ? name : file.name,
      })
    );
  } catch (error) {
    return errorResponse(error);
  }
}
