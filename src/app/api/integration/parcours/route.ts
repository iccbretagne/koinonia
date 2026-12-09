import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { requireIntegrationFullAccess, listJourneyMilestones } from "@/modules/integration";
import { milestoneState } from "@/modules/integration/schemas";
import { logAudit } from "@/lib/audit";
import { createSchema } from "./contract";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const churchId = searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");

    await requireIntegrationFullAccess(churchId);

    const milestoneId = searchParams.get("milestone"); // id d'un jalon (spec 102)
    const search = searchParams.get("search") ?? "";

    const where: Record<string, unknown> = { churchId };
    if (search) {
      where.OR = [
        { firstName: { contains: search } },
        { lastName: { contains: search } },
        { phone: { contains: search } },
        { email: { contains: search } },
      ];
    }

    const journeys = await prisma.personJourney.findMany({
      where,
      orderBy: { createdAt: "desc" },
      include: {
        sourceRequest: { select: { id: true, status: true, assignedFamilyName: true } },
        progress: { select: { key: true, reachedAt: true } },
      },
    });

    if (!milestoneId) return successResponse(journeys);
    const milestone = (await listJourneyMilestones(churchId)).find((m) => m.id === milestoneId);
    if (!milestone) throw new ApiError(404, "Jalon introuvable");
    return successResponse(journeys.filter((j) => milestoneState(milestone, j.progress).status !== "done"));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const body = createSchema.parse(await request.json());
    const { session } = await requireIntegrationFullAccess(body.churchId);

    // Déduplication par téléphone (blocage dur)
    if (body.phone) {
      const existing = await prisma.personJourney.findFirst({
        where: { churchId: body.churchId, phone: body.phone },
        select: { id: true, firstName: true, lastName: true },
      });
      if (existing) {
        throw new ApiError(
          409,
          `Un dossier existe déjà pour ce numéro (${existing.firstName} ${existing.lastName})`
        );
      }
    }

    // Déduplication par email (blocage dur)
    if (body.email) {
      const existing = await prisma.personJourney.findFirst({
        where: { churchId: body.churchId, email: body.email },
        select: { id: true, firstName: true, lastName: true },
      });
      if (existing) {
        throw new ApiError(
          409,
          `Un dossier existe déjà pour cet email (${existing.firstName} ${existing.lastName})`
        );
      }
    }

    // Vérifier que la demande source appartient bien à cette église
    if (body.sourceRequestId) {
      const req = await prisma.familyIntegrationRequest.findUnique({
        where: { id: body.sourceRequestId },
        select: { churchId: true, personJourney: { select: { id: true } } },
      });
      if (req?.churchId !== body.churchId)
        throw new ApiError(404, "Demande source introuvable");
      if (req.personJourney)
        throw new ApiError(409, "Un dossier parcours existe déjà pour cette demande");
    }

    const journey = await prisma.personJourney.create({
      data: {
        churchId: body.churchId,
        firstName: body.firstName,
        lastName: body.lastName,
        phone: body.phone ?? null,
        email: body.email || null,
        sourceRequestId: body.sourceRequestId ?? null,
        notes: body.notes ?? null,
        createdById: session.user.id,
      },
      include: {
        sourceRequest: { select: { id: true, status: true, assignedFamilyName: true } },
      },
    });

    await logAudit({
      userId: session.user.id,
      churchId: body.churchId,
      action: "CREATE",
      entityType: "PersonJourney",
      entityId: journey.id,
      details: { firstName: body.firstName, lastName: body.lastName },
    });

    return successResponse(journey, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
