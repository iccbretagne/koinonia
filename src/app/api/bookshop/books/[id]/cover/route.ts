import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { bookChurchId, deleteCover, readCover, setCover, setCoverFromUrl } from "@/modules/bookshop";
import { coverUrlSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../../_shared";

type Ctx = { params: Promise<{ id: string }> };
const MAX_BODY_BYTES = 9 * 1024 * 1024;

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const { churchId } = await forObject(await bookChurchId(id), "view", "Livre introuvable");
    const buffer = await readCover(churchId, id);
    if (!buffer) throw new ApiError(404, "Pas de couverture");
    return new Response(new Uint8Array(buffer), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await bookChurchId(id), "manage", "Livre introuvable");
    await limit(request, access);
    if ((request.headers.get("content-type") ?? "").startsWith("application/json")) {
      const { url } = coverUrlSchema.parse(await request.json());
      await setCoverFromUrl(access.churchId, id, url, userOf(access));
    } else {
      const length = request.headers.get("content-length");
      if (!length) throw new ApiError(411, "Longueur du corps requise");
      if (Number(length) > MAX_BODY_BYTES) throw new ApiError(413, "Image trop lourde (8 Mo au plus)");
      const file = (await request.formData()).get("file");
      if (!(file instanceof File) || file.size === 0) throw new ApiError(400, "Image manquante");
      await setCover(access.churchId, id, Buffer.from(await file.arrayBuffer()), userOf(access));
    }
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await bookChurchId(id), "manage", "Livre introuvable");
    await limit(request, access);
    await deleteCover(access.churchId, id, userOf(access));
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
