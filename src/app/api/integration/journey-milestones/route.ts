/** GET/PUT /api/integration/journey-milestones — jalons du suivi des arrivants (spec 102). */
import { logAudit } from "@/lib/audit";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { requireIntegrationSettingsAccess, getJourneyMilestoneConfig, saveJourneyMilestones } from "@/modules/integration";
import { putSchema } from "./contract";

export async function GET(request: Request) {
  try {
    const churchId = new URL(request.url).searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");
    await requireIntegrationSettingsAccess(churchId);
    return successResponse(await getJourneyMilestoneConfig(churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const body = putSchema.parse(await request.json());
    const { session } = await requireIntegrationSettingsAccess(body.churchId);
    const before = await getJourneyMilestoneConfig(body.churchId);
    await saveJourneyMilestones(body.churchId, body);
    const after = await getJourneyMilestoneConfig(body.churchId);
    const summary = (c: typeof before) =>
      c.map((m) => ({ label: m.label, archived: m.archived, editors: m.editors, minSteps: m.minSteps, steps: m.steps.map((s) => (s.archived ? `${s.label} (archivée)` : s.label)) }));
    await logAudit({
      userId: session.user.id,
      churchId: body.churchId,
      action: "UPDATE",
      entityType: "JourneyMilestones",
      entityId: body.churchId,
      details: { from: summary(before), to: summary(after) },
    });
    return successResponse(after);
  } catch (error) {
    return errorResponse(error);
  }
}
