import { errorResponse, successResponse } from "@/lib/api-utils";
import { createSettlement } from "@/modules/bookshop";
import { settlementSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";
import { resolveTreasuryAccount } from "../_treasury";

export async function POST(request: Request) {
  try {
    const access = await current("treasury");
    await limit(request, access);
    const input = settlementSchema.parse(await request.json());
    await resolveTreasuryAccount(access.churchId, input.treasuryAccountId, input.date);
    return successResponse(await createSettlement(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
