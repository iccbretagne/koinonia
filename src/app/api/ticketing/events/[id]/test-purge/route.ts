import { successResponse, errorResponse } from "@/lib/api-utils";
import { previewTestPurge, purgeTestBookings } from "@/modules/ticketing";
import { requireEventAction } from "@/modules/ticketing/auth";
import { testPurgeSchema } from "./contract";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    await requireEventAction(id, "configure");
    return successResponse(await previewTestPurge(id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { session } = await requireEventAction(id, "configure");
    const body = testPurgeSchema.parse(await request.json());
    return successResponse(await purgeTestBookings(id, session.user.id!, body));
  } catch (error) {
    return errorResponse(error);
  }
}
