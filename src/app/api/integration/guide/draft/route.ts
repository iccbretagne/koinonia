/** GET/PUT /api/integration/guide/draft — brouillon du guide du conseiller, réservé aux rédacteurs. */
import { successResponse, errorResponse } from "@/lib/api-utils";
import { getGuideDraft, saveGuideDraft } from "@/modules/integration";
import { requireCurrentGuideEdit } from "@/modules/integration/auth";
import { saveSchema } from "./contract";

export async function GET() {
  try {
    const { churchId, session } = await requireCurrentGuideEdit();
    const response = successResponse(await getGuideDraft(churchId, session.user.id));
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const { churchId, session } = await requireCurrentGuideEdit();
    const { document, updatedAt } = saveSchema.parse(await request.json());
    return successResponse(await saveGuideDraft(churchId, session.user.id, document, updatedAt));
  } catch (error) {
    return errorResponse(error);
  }
}
