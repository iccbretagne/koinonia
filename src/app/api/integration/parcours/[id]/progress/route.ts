import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { getJourneyRoles, isJourneyReferent, journeyChurchId, listJourneyMilestones, setJourneyProgress } from "@/modules/integration";
import { canEditMilestone } from "@/modules/integration/schemas";
import { progressSchema } from "./contract";

/** PUT /api/integration/parcours/[id]/progress — cocher ou décocher un jalon (spec 102). */
export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const churchId = await journeyChurchId(id);
    if (!churchId) throw new ApiError(404, "Dossier introuvable");

    const body = progressSchema.parse(await request.json());
    const roles = await getJourneyRoles(session, churchId);
    const teams = [...roles.teams];
    if (!roles.manage && (await isJourneyReferent(id, session.user.id!))) teams.push("REFERENT");
    // Aucun lien avec le suivi : on ne révèle pas l'existence du dossier.
    if (!roles.manage && teams.length === 0) throw new ApiError(404, "Dossier introuvable");

    const milestone = (await listJourneyMilestones(churchId)).find((m) => m.id === body.milestoneId);
    if (!milestone) throw new ApiError(404, "Jalon introuvable");
    if (!canEditMilestone(milestone, { manage: roles.manage, teams })) throw new ApiError(403, `Vous ne pouvez pas cocher « ${milestone.label} ».`);

    const progress = await setJourneyProgress(id, churchId, body, session.user.id ?? null);
    const step = milestone.steps.find((s) => s.id === body.stepId);
    await logAudit({
      userId: session.user.id,
      churchId,
      action: "UPDATE",
      entityType: "PersonJourney",
      entityId: id,
      details: { milestone: milestone.label, step: step?.label ?? null, reached: body.reached },
    });
    return successResponse(progress);
  } catch (error) {
    return errorResponse(error);
  }
}
