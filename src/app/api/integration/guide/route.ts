/**
 * GET /api/integration/guide — guide du conseiller de l'église courante (spec 094), tel que publié.
 * Contenu privé : droit de lecture vérifié à chaque appel, jamais mis en cache.
 */
import { successResponse, errorResponse } from "@/lib/api-utils";
import { getPublishedGuide } from "@/modules/integration";
import { requireCurrentGuideRead } from "@/modules/integration/auth";

export async function GET() {
  try {
    const { churchId, access } = await requireCurrentGuideRead();
    const response = successResponse({ published: await getPublishedGuide(churchId), canEdit: access.edit });
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
