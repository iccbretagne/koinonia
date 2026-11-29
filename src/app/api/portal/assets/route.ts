import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { requireRateLimit, RATE_LIMIT_MUTATION } from "@/lib/rate-limit";
import { listAssets, uploadAsset } from "@/modules/portal";
import { requireCurrentPortalEdit } from "@/modules/portal/auth";

const MAX_BYTES = 8 * 1024 * 1024;

export async function GET() {
  try {
    const { churchId } = await requireCurrentPortalEdit();
    return successResponse(await listAssets(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const { churchId, session } = await requireCurrentPortalEdit();
    requireRateLimit(request, { prefix: `portal-asset-upload:${session.user.id}`, ...RATE_LIMIT_MUTATION });
    const length = Number(request.headers.get("content-length") ?? "0");
    if (length > MAX_BYTES + 64 * 1024) throw new ApiError(413, "Image trop lourde (8 Mo au plus)");
    const form = await request.formData();
    const file = form.get("file");
    if (!(file instanceof File)) throw new ApiError(400, "Aucune image fournie");
    const alt = form.get("alt");
    const name = form.get("name");
    return successResponse(
      await uploadAsset(churchId, session.user.id, Buffer.from(await file.arrayBuffer()), {
        alt: typeof alt === "string" ? alt : "",
        name: typeof name === "string" && name.trim() ? name : file.name,
      })
    );
  } catch (error) {
    return errorResponse(error);
  }
}
