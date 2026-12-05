import { errorResponse, successResponse } from "@/lib/api-utils";
import { declareAdjustment, listAdjustments } from "@/modules/bookshop";
import { adjustmentInputSchema } from "@/modules/bookshop/schemas";
import { actorOf, current, limit, STOCK_WRITE } from "../_shared";

const STATUSES = ["PENDING", "APPLIED", "REJECTED"] as const;

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const raw = new URL(request.url).searchParams.get("status");
    const status = STATUSES.find((s) => s === raw);
    return successResponse({ adjustments: await listAdjustments(churchId, { status }) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    await limit(request, access);
    const input = adjustmentInputSchema.parse(await request.json());
    return successResponse(await declareAdjustment(access.churchId, input, actorOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
