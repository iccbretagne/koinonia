import { errorResponse, successResponse } from "@/lib/api-utils";
import { getReservation, reservationChurchId, updateReservation } from "@/modules/bookshop";
import { reservationUpdateSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../_shared";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await reservationChurchId(id), "sell", "Réservation introuvable");
    return successResponse(await getReservation(access.churchId, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await reservationChurchId(id), "sell", "Réservation introuvable");
    await limit(request, access);
    const input = reservationUpdateSchema.parse(await request.json());
    return successResponse(await updateReservation(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
