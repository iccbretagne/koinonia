/**
 * GET/PUT /api/portal — portail d'accueil de l'église courante (spec 094) : lecture et
 * enregistrement du brouillon. Le public ne voit rien de ce qui passe ici.
 */
import { successResponse, errorResponse } from "@/lib/api-utils";
import { getPortal, saveDraft } from "@/modules/portal";
import { requireCurrentPortalEdit } from "@/modules/portal/auth";
import { saveSchema } from "./contract";

export async function GET() {
  try {
    const { churchId, session } = await requireCurrentPortalEdit();
    return successResponse(await getPortal(churchId, session.user.id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const { churchId, session } = await requireCurrentPortalEdit();
    const { document, updatedAt } = saveSchema.parse(await request.json());
    return successResponse(await saveDraft(churchId, session.user.id, document, updatedAt));
  } catch (error) {
    return errorResponse(error);
  }
}
