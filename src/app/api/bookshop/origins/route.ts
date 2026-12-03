import { errorResponse, successResponse } from "@/lib/api-utils";
import { createOrigin, listOrigins } from "@/modules/bookshop";
import { originInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("view");
    return successResponse({ origins: await listOrigins(churchId) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const input = originInputSchema.parse(await request.json());
    return successResponse(await createOrigin(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
