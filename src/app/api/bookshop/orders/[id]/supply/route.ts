import { errorResponse, successResponse } from "@/lib/api-utils";
import { getSupplierOrder, orderSides, supplyOrderAction } from "@/modules/bookshop";
import { orderSupplyActionSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../../_shared";

type Ctx = { params: Promise<{ id: string }> };

/** Côté fournisseur : l'église qui fait foi est l'église fournisseur de la commande. */
async function guard(id: string) {
  return forObject((await orderSides(id))?.supplierChurchId ?? null, "manage", "Commande introuvable");
}

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await guard(id);
    return successResponse(await getSupplierOrder(access.churchId, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await guard(id);
    await limit(request, access);
    const input = orderSupplyActionSchema.parse(await request.json());
    return successResponse(await supplyOrderAction(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
