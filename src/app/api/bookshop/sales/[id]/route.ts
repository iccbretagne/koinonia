import { errorResponse, successResponse } from "@/lib/api-utils";
import { getSale, saleChurchId } from "@/modules/bookshop";
import { forObject } from "../../_shared";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { churchId } = await forObject(await saleChurchId(id), "view", "Vente introuvable");
    return successResponse(await getSale(churchId, id));
  } catch (error) {
    return errorResponse(error);
  }
}
