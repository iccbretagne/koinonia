import { errorResponse, successResponse } from "@/lib/api-utils";
import { giveShare, listShares } from "@/modules/bookshop";
import { shareInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const access = await current("manage");
    return successResponse(await listShares(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const { clientChurchId } = shareInputSchema.parse(await request.json());
    return successResponse(await giveShare(access.churchId, clientChurchId, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
