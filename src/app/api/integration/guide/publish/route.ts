/** POST/DELETE /api/integration/guide/publish — publier ou retirer le guide du conseiller. */
import { successResponse, errorResponse } from "@/lib/api-utils";
import { publishGuide, unpublishGuide } from "@/modules/integration";
import { requireCurrentGuideEdit } from "@/modules/integration/auth";
import { publishSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const { churchId, session } = await requireCurrentGuideEdit();
    const { updatedAt } = publishSchema.parse(await request.json());
    return successResponse(await publishGuide(churchId, session.user.id, updatedAt));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const { churchId, session } = await requireCurrentGuideEdit();
    return successResponse(await unpublishGuide(churchId, session.user.id));
  } catch (error) {
    return errorResponse(error);
  }
}
