import { successResponse, errorResponse } from "@/lib/api-utils";
import { publish, unpublish } from "@/modules/portal";
import { requireCurrentPortalPublish } from "@/modules/portal/auth";
import { publishSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const { churchId, session } = await requireCurrentPortalPublish();
    const { updatedAt } = publishSchema.parse(await request.json());
    return successResponse(await publish(churchId, session.user.id, updatedAt));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const { churchId, session } = await requireCurrentPortalPublish();
    return successResponse(await unpublish(churchId, session.user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
