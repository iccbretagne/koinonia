/**
 * GET/PUT /api/integration/settings — délais avant relance des demandes en attente
 * (spec 051), texte d'information et choix de l'intention (spec 094), réglables par l'Admin/Secrétaire et le responsable de l'équipe intégration.
 */
import { logAudit } from "@/lib/audit";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import {
  requireIntegrationSettingsAccess,
  getIntegrationSettings,
  updateIntegrationSettings,
} from "@/modules/integration";
import { schema } from "./contract";

export async function GET(request: Request) {
  try {
    const churchId = new URL(request.url).searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");
    await requireIntegrationSettingsAccess(churchId);
    return successResponse(await getIntegrationSettings(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const { churchId, privacyNotice, ...rest } = schema.parse(await request.json());
    const { session } = await requireIntegrationSettingsAccess(churchId);
    const before = await getIntegrationSettings(churchId);
    const data = {
      ...rest,
      // Texte simple : espaces retirés, vide = texte par défaut (jamais interprété comme du HTML).
      ...(privacyNotice !== undefined && { privacyNotice: privacyNotice?.trim() || null }),
    };
    const updated = await updateIntegrationSettings(churchId, data);
    await logAudit({
      userId: session.user.id,
      churchId,
      action: "UPDATE",
      entityType: "IntegrationSettings",
      entityId: churchId,
      details: {
        intentionChoiceEnabled: { from: before.intentionChoiceEnabled, to: updated.intentionChoiceEnabled },
        // Ancien et nouveau texte : retrouver ce à quoi une personne a consenti à une date donnée.
        privacyNotice: { from: before.privacyNotice, to: updated.privacyNotice },
      },
    });
    return successResponse(updated);
  } catch (error) {
    return errorResponse(error);
  }
}
