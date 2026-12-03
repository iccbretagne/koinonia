import { errorResponse, successResponse } from "@/lib/api-utils";
import { assertBookshopWritable, basketChurchId, takeBasket } from "@/modules/bookshop";
import { forObject, userOf } from "../../../_shared";

type Ctx = { params: Promise<{ id: string }> };

export async function POST(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await basketChurchId(id), "sell", "Panier introuvable");
    await assertBookshopWritable(access.churchId);
    return successResponse(await takeBasket(access.churchId, id, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
