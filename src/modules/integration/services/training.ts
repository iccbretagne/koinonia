import { prisma } from "@/lib/prisma";

/** Formations et assiduité d'un parcours (spec 100). */
const FIELDS = { pcnc001: "pcnc001At", pcnc101: "pcnc101At", pcnc201: "pcnc201At", rtt: "rttAt" } as const;

export const TRAINING_SELECT = {
  id: true,
  pcnc001At: true,
  pcnc101At: true,
  pcnc201At: true,
  rttAt: true,
  assiduous: true,
  assiduousAt: true,
} as const;

export type TrainingPatch = Partial<Record<keyof typeof FIELDS | "assiduous", boolean>>;

export async function journeyChurchId(journeyId: string): Promise<string | null> {
  return (await prisma.personJourney.findUnique({ where: { id: journeyId }, select: { churchId: true } }))?.churchId ?? null;
}

/** Le référent MSDP en charge de la personne (compte ou profil pastoral lié au compte). */
export async function isJourneyReferent(journeyId: string, userId: string): Promise<boolean> {
  const count = await prisma.msdpFollowUp.count({
    where: {
      personJourneyId: journeyId,
      status: { notIn: ["ABANDONED"] },
      OR: [{ assignedConseillerMsdpId: userId }, { assignedProfile: { userId } }],
    },
  });
  return count > 0;
}

/** Coche (date à maintenant) ou décoche (date effacée) formations et assiduité. */
export async function updateJourneyTraining(journeyId: string, body: TrainingPatch, now: Date = new Date()) {
  const data: Record<string, Date | boolean | null> = {};
  for (const [key, column] of Object.entries(FIELDS)) {
    const value = body[key as keyof typeof FIELDS];
    if (value !== undefined) data[column] = value ? now : null;
  }
  if (body.assiduous !== undefined) {
    data.assiduous = body.assiduous;
    data.assiduousAt = body.assiduous ? now : null;
  }
  return prisma.personJourney.update({ where: { id: journeyId }, data, select: TRAINING_SELECT });
}
