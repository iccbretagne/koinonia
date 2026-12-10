import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { getClientIp, requireRateLimit } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import {
  FormChangedError,
  normalizePhoto,
  parseApplicationAnswers,
  resolvePublicChurch,
  resolveSubmissionVersion,
  submitApplication,
} from "@/modules/serving";
import { FORM_CHANGED, PHOTO_MAX_BYTES, publicApplicationSchema } from "@/modules/serving/schemas";

/** Photo de 8 Mo plus les champs texte et l'enveloppe multipart. */
const MAX_BODY_BYTES = 9 * 1024 * 1024;

/** Champs texte du multipart (réponses en JSON, version vue, consentement, anti-robot). */
function formFields(form: FormData): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [key, value] of form.entries()) {
    if (typeof value === "string") fields[key] = value;
  }
  return fields;
}

export async function POST(request: Request, { params }: { params: Promise<{ churchSlug: string }> }) {
  try {
    // Taille bornée avant toute lecture du corps.
    const length = request.headers.get("content-length");
    if (!length) throw new ApiError(411, "Longueur de la requête requise");
    if (Number(length) > MAX_BODY_BYTES) throw new ApiError(413, "La photo dépasse 8 Mo.");

    const { churchSlug } = await params;
    const church = await resolvePublicChurch(churchSlug);
    if (!church) throw new ApiError(404, "Formulaire non disponible");

    const ip = getClientIp(request);
    requireRateLimit(request, { prefix: `public-serving:${ip}`, windowMs: 60_000, max: 5 });

    const form = await request.formData();
    const fields = formFields(form);
    // Champ piège rempli : faux succès, rien n'est enregistré.
    if (typeof fields.website === "string" && fields.website.trim() !== "") {
      return successResponse({ ok: true }, 201);
    }

    const token = typeof fields.turnstileToken === "string" ? fields.turnstileToken : "";
    if (!token || !(await verifyTurnstile(token, ip))) {
      throw new ApiError(400, "Vérification anti-robots échouée. Recharge la page et réessaie.");
    }

    const body = publicApplicationSchema.parse(fields);
    // Version remplie (spec 103) : celle que le candidat a vue, si elle est encore acceptée.
    const version = await resolveSubmissionVersion(church.id, body.formVersion);
    const { values, identity } = parseApplicationAnswers(version.definition, body.answers);

    const photo = form.get("photo");
    if (!(photo instanceof File) || photo.size === 0) throw new ApiError(400, "La photo est requise.");
    if (photo.size > PHOTO_MAX_BYTES) throw new ApiError(400, "Photo trop lourde (8 Mo maximum).");
    const jpeg = await normalizePhoto(Buffer.from(new Uint8Array(await photo.arrayBuffer())));

    const { manageToken } = await submitApplication(
      church.id,
      church.pvsDeptIds,
      { versionId: version.versionId, answers: values, identity },
      jpeg
    );
    // Lien de rendez-vous (spec 082) : rendu à la personne qui vient d'envoyer sa fiche.
    return successResponse({ ok: true, manageToken }, 201);
  } catch (error) {
    if (error instanceof FormChangedError) {
      // Le formulaire a changé : le candidat recharge la version en ligne, ses réponses valables gardées.
      return successResponse({ error: error.message, code: FORM_CHANGED, form: error.current }, 409);
    }
    return errorResponse(error);
  }
}
