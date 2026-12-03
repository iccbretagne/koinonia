import { errorResponse, successResponse } from "@/lib/api-utils";
import { listSessions, openSession } from "@/modules/bookshop";
import { sessionOpenSchema } from "@/modules/bookshop/schemas";
import { current, limit, STOCK_WRITE, userOf } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("view");
    return successResponse({ sessions: await listSessions(churchId) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current(STOCK_WRITE);
    await limit(request, access);
    const input = sessionOpenSchema.parse(await request.json());
    return successResponse(await openSession(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
