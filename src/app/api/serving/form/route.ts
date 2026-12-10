import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireRateLimit, RATE_LIMIT_MUTATION } from "@/lib/rate-limit";
import { discardServingFormDraft, getServingForm, publishServingForm, saveServingFormDraft } from "@/modules/serving";
import { requireServingFormEdit, requireServingManage } from "@/modules/serving/auth";
import { servingFormActionSchema, servingFormDraftSchema, servingFormQuerySchema } from "./contract";

/** Formulaire de candidature de l'église (spec 103) : lecture par le PVS, écriture par ses responsables. */
export async function GET(request: Request) {
  try {
    const { churchId } = servingFormQuerySchema.parse({ churchId: new URL(request.url).searchParams.get("churchId") ?? "" });
    const actor = await requireServingManage(churchId);
    return successResponse(await getServingForm(actor));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const input = servingFormDraftSchema.parse(await request.json());
    const actor = await requireServingFormEdit(input.churchId);
    requireRateLimit(request, { prefix: `serving-form:${actor.userId}`, ...RATE_LIMIT_MUTATION });
    return successResponse(await saveServingFormDraft(actor, input.definition, input.baseRevision));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const input = servingFormActionSchema.parse(await request.json());
    const actor = await requireServingFormEdit(input.churchId);
    requireRateLimit(request, { prefix: `serving-form:${actor.userId}`, ...RATE_LIMIT_MUTATION });
    return successResponse(
      input.action === "publish"
        ? await publishServingForm(actor, input.baseRevision)
        : await discardServingFormDraft(actor, input.baseRevision)
    );
  } catch (error) {
    return errorResponse(error);
  }
}
