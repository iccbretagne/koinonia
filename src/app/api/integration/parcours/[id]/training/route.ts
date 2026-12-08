import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { canEditTraining } from "@/modules/integration";
import { trainingSchema } from "./contract";

const FIELDS = {
  pcnc001: "pcnc001At",
  pcnc101: "pcnc101At",
  pcnc201: "pcnc201At",
  rtt: "rttAt",
} as const;

const TRAINING_SELECT = {
  id: true,
  pcnc001At: true,
  pcnc101At: true,
  pcnc201At: true,
  rttAt: true,
  assiduous: true,
  assiduousAt: true,
} as const;

/** Le référent MSDP en charge de la personne (compte ou profil pastoral lié au compte). */
async function isJourneyReferent(journeyId: string, userId: string): Promise<boolean> {
  const count = await prisma.msdpFollowUp.count({
    where: {
      personJourneyId: journeyId,
      status: { notIn: ["ABANDONED"] },
      OR: [{ assignedConseillerMsdpId: userId }, { assignedProfile: { userId } }],
    },
  });
  return count > 0;
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const journey = await prisma.personJourney.findUnique({ where: { id }, select: { id: true, churchId: true } });
    if (!journey) throw new ApiError(404, "Dossier introuvable");
    const allowed =
      (await canEditTraining(session, journey.churchId)) || (await isJourneyReferent(id, session.user.id!));
    if (!allowed) throw new ApiError(404, "Dossier introuvable");

    const body = trainingSchema.parse(await request.json());
    const now = new Date();
    const data: Record<string, Date | boolean | null> = {};
    for (const [key, column] of Object.entries(FIELDS)) {
      const value = body[key as keyof typeof FIELDS];
      if (value !== undefined) data[column] = value ? now : null;
    }
    if (body.assiduous !== undefined) {
      data.assiduous = body.assiduous;
      data.assiduousAt = body.assiduous ? now : null;
    }

    const updated = await prisma.personJourney.update({ where: { id }, data, select: TRAINING_SELECT });
    await logAudit({
      userId: session.user.id,
      churchId: journey.churchId,
      action: "UPDATE",
      entityType: "PersonJourney",
      entityId: id,
      details: { training: body },
    });
    return successResponse(updated);
  } catch (error) {
    return errorResponse(error);
  }
}
