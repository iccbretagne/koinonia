import { errorResponse, successResponse } from "@/lib/api-utils";
import { bookChurchId, getBook, updateBook } from "@/modules/bookshop";
import { bookUpdateSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../_shared";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const { churchId } = await forObject(await bookChurchId(id), "view", "Livre introuvable");
    return successResponse(await getBook(churchId, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await bookChurchId(id), "manage", "Livre introuvable");
    await limit(request, access);
    const input = bookUpdateSchema.parse(await request.json());
    return successResponse(await updateBook(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
