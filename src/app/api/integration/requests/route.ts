import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import {
  requireIntegrationAccess,
  buildConfirmationEmail,
  initialRequestStatusData,
  integrationBus,
  notifyIntegrationTeamNewRequest,
  getIntegrationSettings,
  isFamilylessIntention,
  openTracks,
  pickWelcomeEvent,
  welcomeEvents,
  submitDraft,
} from "@/modules/integration";
import { sendEmail } from "@/lib/email";
import { geocodeAddress, findFamilyByCoords } from "@/lib/family-geo";
import { requireRateLimit, getClientIp } from "@/lib/rate-limit";
import { verifyTurnstile } from "@/lib/turnstile";
import type { FamilyAgeRange, FamilyChurchStatus, FamilyIntegrationStatus, Prisma } from "@/generated/prisma/client";
import { createSchema } from "./contract";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const churchId = searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");

    const { scope } = await requireIntegrationAccess(churchId);

    const status = searchParams.get("status") as FamilyIntegrationStatus | null;
    const familyId = searchParams.get("familyId");
    const search = searchParams.get("search");

    const where: Prisma.FamilyIntegrationRequestWhereInput = {
      churchId,
      archivedAt: null,
      ...(status && { status }),
      ...(familyId && { assignedFamilyId: Number.parseInt(familyId) }),
      ...(scope.scoped && { assignedFamilyId: { in: scope.familyIds } }),
      ...(search && {
        OR: [
          { firstName: { contains: search } },
          { lastName: { contains: search } },
          { email: { contains: search } },
          { phone: { contains: search } },
        ],
      }),
    };

    const requests = await prisma.familyIntegrationRequest.findMany({
      where,
      include: {
        assignedBerger: { select: { id: true, name: true, email: true } },
        member: { select: { id: true, firstName: true, lastName: true } },
      },
      orderBy: { submittedAt: "desc" },
    });

    return successResponse(requests);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    requireRateLimit(request, { prefix: `integration-requests:public:${getClientIp(request)}`, windowMs: 60_000, max: 5 });

    const body = await request.json();
    // Onglet ouvert avant le déploiement : l'ancien formulaire n'envoie pas le consentement. Message
    // lisible, sans `details` (que l'ancien formulaire rattacherait à un champ inexistant) ;
    // contrôlé avant le parse pour que le contrat Zod reste exact.
    if (body?.dataConsent !== true) {
      throw new ApiError(400, "Rechargez la page pour accepter le traitement de vos données");
    }
    const data = createSchema.parse(body);

    // Preuve d'humanite verifiee AVANT tout effet de bord : chaque soumission declenche
    // sinon un geocodage externe, plusieurs creations en base et un email vers une adresse
    // choisie par l'appelant. Le rate-limit par IP seul ne distingue pas un script d'un
    // humain (spec 030).
    const humanVerified = await verifyTurnstile(data.turnstileToken, getClientIp(request));
    if (!humanVerified) {
      throw new ApiError(400, "Vérification anti-robots échouée. Veuillez réessayer.");
    }

    // Vérifier que l'église existe
    const church = await prisma.church.findUnique({
      where: { id: data.churchId },
      select: { id: true, name: true },
    });
    if (!church) throw new ApiError(404, "Église introuvable");

    // Vérifier le lien membre si fourni
    if (data.memberId) {
      const member = await prisma.member.findFirst({
        where: {
          id: data.memberId,
          departments: { some: { department: { ministry: { churchId: data.churchId } } } },
        },
        select: { id: true },
      });
      if (!member) throw new ApiError(400, "Membre introuvable");
    }

    // Intention (spec 094) : ignorée si l'église n'a pas activé le choix ; sans famille
    // (DISCOVER/ACCOMPANY), aucune adresse n'est conservée ni envoyée à un service externe.
    const settings = await getIntegrationSettings(data.churchId);
    const steppedForm = data.firstVisit !== undefined;
    const intention = settings.intentionChoiceEnabled || steppedForm ? (data.intention ?? null) : null;
    const intentionOther = intention === "OTHER" ? data.intentionOther?.trim() || null : null;
    const tracks = openTracks({ firstVisit: data.firstVisit ?? null, salvationCall: data.salvationCall });
    const familyless = isFamilylessIntention(intention);
    const address = familyless ? null : data.address || null;
    const now = new Date();
    const welcomeEvent = pickWelcomeEvent(await welcomeEvents(data.churchId, now), now);

    // Géolocalisation de l'adresse
    let lat: number | null = null;
    let lng: number | null = null;
    let suggestedFamilyId: number | null = null;
    let suggestedFamilyName: string | null = null;

    if (address) {
      const geo = await geocodeAddress(address);
      if (geo) {
        lat = geo.lat;
        lng = geo.lng;
        const family = await findFamilyByCoords(geo.lat, geo.lng);
        if (family) {
          suggestedFamilyId = family.familyId;
          suggestedFamilyName = family.familyName;
        }
      }
    }

    // Demande d'intégration + dossier de parcours + annonce à `care` (soin pastoral, appel au
    // salut) dans une même transaction (spec 052, ADR-0015) : `integration` n'écrit plus
    // directement d'`AppointmentRequest`, il émet `request.submitted` — `care`, s'il est actif,
    // y réagit pour créer la demande de rendez-vous et/ou le suivi de nouveau converti. Un échec
    // de cette création fait échouer la soumission plutôt que de perdre silencieusement un appel
    // au salut ou une demande de soin pastoral.
    const integrationRequest = await prisma.$transaction(async (tx) => {
      const created = await tx.familyIntegrationRequest.create({
        data: {
          churchId: data.churchId,
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email || null,
          phone: data.phone,
          address,
          lat,
          lng,
          ageRange: data.ageRange as FamilyAgeRange,
          churchStatus: data.churchStatus as FamilyChurchStatus,
          memberId: data.memberId || null,
          pastoralCareRequested: data.pastoralCareRequested,
          salvationCall: data.salvationCall,
          suggestedFamilyId,
          suggestedFamilyName,
          contactConsent: data.contactConsent,
          dataConsentAt: now,
          intention,
          intentionOther,
          firstVisit: data.firstVisit ?? null,
          integrationTrack: tracks.integration,
          eventId: welcomeEvent?.id ?? null,
          ...initialRequestStatusData(data.contactConsent, now),
        },
      });

      // Dossier de parcours (dédup silencieux si doublon téléphone/email)
      let personJourneyId: string | null = null;
      const journey = await tx.personJourney
        .create({
          data: {
            churchId: data.churchId,
            firstName: data.firstName,
            lastName: data.lastName,
            phone: data.phone,
            email: data.email || null,
            sourceRequestId: created.id,
          },
        })
        .catch(() => null);
      personJourneyId = journey?.id ?? null;

      await integrationBus.emit(
        "request.submitted",
        { tx, churchId: data.churchId },
        {
          requestId: created.id,
          churchId: data.churchId,
          firstName: data.firstName,
          lastName: data.lastName,
          phone: data.phone,
          email: data.email || null,
          salvationCall: data.salvationCall,
          pastoralCare: data.pastoralCareRequested
            ? { message: data.pastoralMessage || "Demande de soin pastoral via formulaire d'intégration famille." }
            : null,
          personJourneyId,
        }
      );

      if (data.draftId && data.draftSecret) {
        await submitDraft(tx, { id: data.draftId, secret: data.draftSecret, churchId: data.churchId }, now);
      }

      return created;
    });

    // L'équipe intégration est prévenue de l'arrivée de la demande (in-app + email selon sa
    // préférence) — seulement si la piste Intégration est ouverte (spec 100) : un nouveau converti
    // déjà connu ne concerne que l'équipe MSDP, prévenue par le module care.
    if (tracks.integration) await notifyIntegrationTeamNewRequest({
      churchId: data.churchId,
      requestId: integrationRequest.id,
      firstName: data.firstName,
      lastName: data.lastName,
    });

    // Email de confirmation au demandeur
    if (data.email) {
      await sendEmail({
        to: data.email,
        subject: `${church.name} — Demande d'intégration reçue`,
        html: buildConfirmationEmail({
          firstName: data.firstName,
          churchName: church.name,
          suggestedFamilyName,
          pastoralCare: data.pastoralCareRequested,
          contactLater: data.contactConsent === "LATER",
          neutral: familyless,
        }),
      }).catch(() => {
        // Email non bloquant
      });
    }

    return successResponse(
      { id: integrationRequest.id, suggestedFamilyName },
      201
    );
  } catch (error) {
    return errorResponse(error);
  }
}

