import { errorResponse, successResponse } from "@/lib/api-utils";
import { adjustmentChurchId, reviewAdjustment } from "@/modules/bookshop";
import { adjustmentReviewSchema } from "@/modules/bookshop/schemas";
import { actorOf, forObject, limit } from "../../_shared";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const access = await forObject(await adjustmentChurchId(id), "manage", "Ajustement introuvable");
    await limit(request, access);
    const review = adjustmentReviewSchema.parse(await request.json());
    return successResponse(await reviewAdjustment(access.churchId, id, review, actorOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
