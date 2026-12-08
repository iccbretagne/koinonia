import { prisma } from "@/lib/prisma";
import { integrationBus } from "../bus";
import type { AgeRange } from "../schemas";

/**
 * Saisie rapide d'un nouveau converti par l'équipe MSDP (spec 100) : recherche d'une fiche
 * existante, doublons au même téléphone, création d'une fiche sans piste Intégration. Le suivi
 * MSDP est créé par `care` en réaction à `request.submitted` (ADR-0015), comme pour le formulaire.
 */

export async function searchConvertCandidates(churchId: string, q: string) {
  const digits = q.replaceAll(/\D/g, "");
  const words = q.split(/\s+/).filter(Boolean);
  const rows = await prisma.familyIntegrationRequest.findMany({
    where: {
      churchId,
      archivedAt: null,
      OR: [
        ...words.map((w) => ({ OR: [{ firstName: { contains: w } }, { lastName: { contains: w } }] })),
        ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-8) } }] : []),
      ],
    },
    select: { id: true, firstName: true, lastName: true, phone: true, integrationTrack: true, msdpFollowUp: { select: { id: true } } },
    orderBy: { submittedAt: "desc" },
    take: 10,
  });
  return rows.map((r) => ({
    id: r.id,
    name: `${r.firstName} ${r.lastName}`,
    phone: r.phone,
    newcomer: r.integrationTrack,
    hasFollowUp: Boolean(r.msdpFollowUp),
  }));
}

/** Fiches de l'église au même téléphone (8 derniers chiffres). */
export async function phoneDuplicates(churchId: string, phone: string) {
  const digits = phone.replaceAll(/\D/g, "");
  if (digits.length < 8) return [];
  const same = await prisma.familyIntegrationRequest.findMany({
    where: { churchId, archivedAt: null, phone: { contains: digits.slice(-8) } },
    select: { id: true, firstName: true, lastName: true },
    take: 5,
  });
  return same.map((s) => ({ id: s.id, name: `${s.firstName} ${s.lastName}` }));
}

/** Marque l'appel au salut sur une fiche existante à laquelle la piste MSDP s'ajoute. */
export async function markSalvationCall(requestId: string) {
  await prisma.familyIntegrationRequest.update({ where: { id: requestId }, data: { salvationCall: true } });
}

/** Fiche sans piste Intégration + parcours + annonce à `care`, dans une transaction. */
export async function createConvertFile(params: {
  churchId: string;
  userId: string;
  firstName: string;
  lastName: string;
  phone: string;
  address: string | null;
  ageRange: AgeRange;
  now: Date;
}): Promise<{ id: string }> {
  const { churchId, userId, firstName, lastName, phone, address, ageRange, now } = params;
  return prisma.$transaction(async (tx) => {
    const req = await tx.familyIntegrationRequest.create({
      data: {
        churchId,
        firstName,
        lastName,
        phone,
        address,
        ageRange,
        churchStatus: "REGULAR",
        salvationCall: true,
        firstVisit: false,
        integrationTrack: false,
        contactConsent: "NOW",
        dataConsentAt: now,
        status: "SUBMITTED",
      },
      select: { id: true },
    });
    const journey = await tx.personJourney.create({
      data: { churchId, firstName, lastName, phone, sourceRequestId: req.id, createdById: userId },
      select: { id: true },
    });
    await integrationBus.emit(
      "request.submitted",
      { tx, churchId },
      { requestId: req.id, churchId, firstName, lastName, phone, email: null, salvationCall: true, pastoralCare: null, personJourneyId: journey.id }
    );
    return req;
  });
}
