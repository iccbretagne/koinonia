import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { requireRateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import { acknowledgeOnlineReservation, createReservation, storefrontChurch } from "@/modules/bookshop";
import { publicReservationSchema } from "@/modules/bookshop/schemas";

type Ctx = { params: Promise<{ churchSlug: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const { churchSlug } = await params;
    const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    requireRateLimit(request, { prefix: `bookshop-public:${ip}`, windowMs: 3_600_000, max: 5 });
    const church = await storefrontChurch(churchSlug);
    if (!church) throw new ApiError(404, "Page non disponible");
    const data = publicReservationSchema.parse(await request.json());
    if (!(await verifyTurnstile(data.turnstileToken, ip))) throw new ApiError(400, "Vérification anti-robots échouée. Veuillez réessayer.");
    const { consent: _consent, turnstileToken: _token, ...input } = data;
    const row = await createReservation(church.id, input, { source: "ONLINE", userId: null, consentAt: new Date() });
    await acknowledgeOnlineReservation(church.id, row.id);
    return successResponse({ ok: true }, 201);
  } catch (error) {
    return errorResponse(error);
  }
}
