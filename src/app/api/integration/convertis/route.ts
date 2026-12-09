import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { createConvertFile, markSalvationCall, phoneDuplicates } from "@/modules/integration";
import { canIntakeConvert } from "./_access";
import { intakeSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = intakeSchema.parse(await request.json());
    const { churchId } = body;
    if (!(await canIntakeConvert(session, churchId))) throw new ApiError(404, "Introuvable");
    const userId = session.user.id!;

    // Fiche existante : la piste MSDP s'y ajoute (aucun doublon).
    if ("existingRequestId" in body) {
      const care = await import("@/modules/care");
      const followUp = await care.startMsdpFollowUpFromIntegrationRequest({ integrationRequestId: body.existingRequestId, churchId });
      await markSalvationCall(body.existingRequestId);
      await logAudit({ userId, churchId, action: "CREATE", entityType: "MsdpFollowUp", entityId: followUp.id, details: { intake: "existing", requestId: body.existingRequestId } });
      return successResponse({ requestId: body.existingRequestId }, 201);
    }

    if (!body.confirmDuplicate) {
      const duplicates = await phoneDuplicates(churchId, body.phone);
      if (duplicates.length > 0) return successResponse({ error: "Une fiche existe déjà avec ce téléphone", duplicates }, 409);
    }

    const created = await createConvertFile({
      churchId,
      userId,
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
      address: body.address || null,
      ageRange: body.ageRange,
      now: new Date(),
    });
    await logAudit({ userId, churchId, action: "CREATE", entityType: "FamilyIntegrationRequest", entityId: created.id, details: { intake: "convert" } });
    return successResponse({ requestId: created.id }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
