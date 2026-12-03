import { errorResponse, successResponse } from "@/lib/api-utils";
import { originChurchId, updateOrigin } from "@/modules/bookshop";
import { originUpdateSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../_shared";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await originChurchId(id), "manage", "Origine introuvable");
    await limit(request, access);
    const input = originUpdateSchema.parse(await request.json());
    return successResponse(await updateOrigin(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
