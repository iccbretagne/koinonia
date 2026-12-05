import { errorResponse, successResponse } from "@/lib/api-utils";
import { bookChurchId, setPackItems } from "@/modules/bookshop";
import { packInputSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../../_shared";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await bookChurchId(id), "manage", "Livre introuvable");
    await limit(request, access);
    const input = packInputSchema.parse(await request.json());
    return successResponse(await setPackItems(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
