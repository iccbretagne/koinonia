import { errorResponse, successResponse } from "@/lib/api-utils";
import { clientOrderAction, getClientOrder, orderSides, updateOrder } from "@/modules/bookshop";
import { orderClientActionSchema, orderUpdateSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../_shared";

type Ctx = { params: Promise<{ id: string }> };

/** Côté invité : l'église qui fait foi est l'église invitée de la commande. */
async function guard(id: string) {
  return forObject((await orderSides(id))?.clientChurchId ?? null, "order", "Commande introuvable");
}

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await guard(id);
    return successResponse(await getClientOrder(access.churchId, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await guard(id);
    await limit(request, access);
    const input = orderUpdateSchema.parse(await request.json());
    return successResponse(await updateOrder(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await guard(id);
    await limit(request, access);
    const { action } = orderClientActionSchema.parse(await request.json());
    return successResponse(await clientOrderAction(access.churchId, id, action, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
