import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { canEditTraining, isJourneyReferent, journeyChurchId, updateJourneyTraining } from "@/modules/integration";
import { trainingSchema } from "./contract";

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const churchId = await journeyChurchId(id);
    if (!churchId) throw new ApiError(404, "Dossier introuvable");
    const allowed = (await canEditTraining(session, churchId)) || (await isJourneyReferent(id, session.user.id!));
    if (!allowed) throw new ApiError(404, "Dossier introuvable");

    const body = trainingSchema.parse(await request.json());
    const updated = await updateJourneyTraining(id, body);
    await logAudit({ userId: session.user.id, churchId, action: "UPDATE", entityType: "PersonJourney", entityId: id, details: { training: body } });
    return successResponse(updated);
  } catch (error) {
    return errorResponse(error);
  }
}
