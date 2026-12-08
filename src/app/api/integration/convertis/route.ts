import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { integrationBus } from "@/modules/integration";
import { canIntakeConvert } from "./_access";
import { intakeSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const body = intakeSchema.parse(await request.json());
    const { churchId } = body;
    if (!(await canIntakeConvert(session, churchId))) throw new ApiError(404, "Introuvable");
    const care = await import("@/modules/care");
    const userId = session.user.id!;

    // Fiche existante : la piste MSDP s'y ajoute (aucun doublon).
    if ("existingRequestId" in body) {
      const followUp = await care.startMsdpFollowUpFromIntegrationRequest({ integrationRequestId: body.existingRequestId, churchId });
      await prisma.familyIntegrationRequest.update({ where: { id: body.existingRequestId }, data: { salvationCall: true } });
      await logAudit({ userId, churchId, action: "CREATE", entityType: "MsdpFollowUp", entityId: followUp.id, details: { intake: "existing", requestId: body.existingRequestId } });
      return successResponse({ requestId: body.existingRequestId }, 201);
    }

    const digits = body.phone.replaceAll(/\D/g, "");
    if (!body.confirmDuplicate && digits.length >= 8) {
      const same = await prisma.familyIntegrationRequest.findMany({
        where: { churchId, archivedAt: null, phone: { contains: digits.slice(-8) } },
        select: { id: true, firstName: true, lastName: true },
        take: 5,
      });
      if (same.length > 0)
        return successResponse({ error: "Une fiche existe déjà avec ce téléphone", duplicates: same.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` })) }, 409);
    }

    const now = new Date();
    const created = await prisma.$transaction(async (tx) => {
      const req = await tx.familyIntegrationRequest.create({
        data: {
          churchId,
          firstName: body.firstName,
          lastName: body.lastName,
          phone: body.phone,
          address: body.address || null,
          ageRange: body.ageRange,
          churchStatus: "REGULAR",
          salvationCall: true,
          firstVisit: false,
          integrationTrack: false,
          contactConsent: "NOW",
          dataConsentAt: now,
          status: "SUBMITTED",
        },
      });
      const journey = await tx.personJourney.create({
        data: { churchId, firstName: body.firstName, lastName: body.lastName, phone: body.phone, sourceRequestId: req.id, createdById: userId },
      });
      // Même chemin que le formulaire : `care` crée le suivi de nouveau converti (ADR-0015).
      await integrationBus.emit(
        "request.submitted",
        { tx, churchId },
        {
          requestId: req.id,
          churchId,
          firstName: body.firstName,
          lastName: body.lastName,
          phone: body.phone,
          email: null,
          salvationCall: true,
          pastoralCare: null,
          personJourneyId: journey.id,
        }
      );
      return req;
    });
    await logAudit({ userId, churchId, action: "CREATE", entityType: "FamilyIntegrationRequest", entityId: created.id, details: { intake: "convert" } });
    return successResponse({ requestId: created.id }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
