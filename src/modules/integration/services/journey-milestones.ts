import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import {
  DEFAULT_JOURNEY_MILESTONES,
  journeyCohorts,
  milestoneStats,
  type JourneyCohort,
  type MilestoneStat,
  readEditors,
  type JourneyMilestoneDef,
  type JourneyMilestonesInput,
  type JourneyProgressRow,
} from "../schemas";

/**
 * Jalons du suivi des arrivants, paramétrés par église (spec 102) : jalons simples ou à étapes,
 * avancement par personne dans `journey_progress`. Un jalon ou une étape déjà cochés ne se
 * suppriment pas : ils s'archivent, pour garder l'historique et les statistiques.
 */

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

/** Dossiers, parmi ceux donnés, dont l'appelant est le référent MSDP en charge. */
export async function referentJourneyIds(journeyIds: readonly string[], userId: string): Promise<Set<string>> {
  if (journeyIds.length === 0) return new Set();
  const rows = await prisma.msdpFollowUp.findMany({
    where: {
      personJourneyId: { in: [...journeyIds] },
      status: { notIn: ["ABANDONED"] },
      OR: [{ assignedConseillerMsdpId: userId }, { assignedProfile: { userId } }],
    },
    select: { personJourneyId: true },
  });
  return new Set(rows.map((r) => r.personJourneyId).filter((id): id is string => !!id));
}

/** Crée le jeu par défaut si l'église n'a encore aucun jalon (église créée après la reprise). */
export async function ensureJourneyMilestones(churchId: string): Promise<void> {
  if ((await prisma.journeyMilestone.count({ where: { churchId } })) > 0) return;
  await prisma.$transaction(
    DEFAULT_JOURNEY_MILESTONES.map((m, position) =>
      prisma.journeyMilestone.create({
        data: {
          churchId,
          label: m.label,
          description: m.description,
          position,
          editors: m.editors,
          steps: { create: m.steps.map((s, i) => ({ label: s.label, description: s.description, position: i })) },
        },
      })
    )
  );
}

export interface JourneyMilestoneConfig extends JourneyMilestoneDef {
  archived: boolean;
  /** Personnes ayant au moins une coche sur ce jalon (archiver plutôt que supprimer). */
  used: number;
  steps: (JourneyMilestoneDef["steps"][number] & { archived: boolean; used: number })[];
}

/** Paramétrage complet, archivés compris, pour l'écran des paramètres. */
export async function getJourneyMilestoneConfig(churchId: string): Promise<JourneyMilestoneConfig[]> {
  await ensureJourneyMilestones(churchId);
  const rows = await prisma.journeyMilestone.findMany({
    where: { churchId },
    orderBy: [{ position: "asc" }, { createdAt: "asc" }],
    include: {
      steps: { orderBy: [{ position: "asc" }, { createdAt: "asc" }], include: { _count: { select: { progress: true } } } },
      _count: { select: { progress: true } },
    },
  });
  return rows.map((m) => ({
    id: m.id,
    label: m.label,
    description: m.description,
    editors: readEditors(m.editors),
    minSteps: m.minSteps,
    archived: m.archivedAt !== null,
    used: m._count.progress,
    steps: m.steps.map((s) => ({ id: s.id, label: s.label, description: s.description, archived: s.archivedAt !== null, used: s._count.progress })),
  }));
}

/** Jalons actifs, dans l'ordre réglé, étapes actives seulement. */
export async function listJourneyMilestones(churchId: string): Promise<JourneyMilestoneDef[]> {
  const config = await getJourneyMilestoneConfig(churchId);
  return config
    .filter((m) => !m.archived)
    .map((m) => ({
      id: m.id,
      label: m.label,
      description: m.description,
      editors: m.editors,
      minSteps: m.minSteps,
      steps: m.steps.filter((s) => !s.archived).map((s) => ({ id: s.id, label: s.label, description: s.description })),
    }));
}

/**
 * Enregistre le paramétrage (ordre = ordre reçu). Refuse en 409 de supprimer un jalon ou une
 * étape déjà cochés, ou d'ajouter des étapes à un jalon déjà coché comme jalon simple.
 */
export async function saveJourneyMilestones(churchId: string, input: JourneyMilestonesInput): Promise<void> {
  const current = await prisma.journeyMilestone.findMany({
    where: { churchId },
    include: { steps: { include: { _count: { select: { progress: true } } } }, _count: { select: { progress: true } } },
  });
  const stepsUsed = (m: (typeof current)[number]) => m.steps.reduce((n, st) => n + st._count.progress, 0);
  const byId = new Map(current.map((m) => [m.id, m]));
  const kept = new Set(input.milestones.map((m) => m.id).filter(Boolean));

  for (const m of input.milestones) if (m.id && !byId.has(m.id)) throw new ApiError(404, "Jalon introuvable");
  for (const m of current) {
    if (!kept.has(m.id) && m._count.progress > 0) throw new ApiError(409, `« ${m.label} » a déjà été coché : archivez-le plutôt que de le supprimer.`);
  }
  for (const m of input.milestones) {
    const existing = m.id ? byId.get(m.id) : undefined;
    const activeSteps = m.steps.filter((s) => !s.archived).length;
    if (m.minSteps !== null && m.minSteps > Math.max(activeSteps, 1)) {
      throw new ApiError(400, `« ${m.label} » : ${m.minSteps} étapes exigées pour ${activeSteps} étape${activeSteps > 1 ? "s" : ""}.`);
    }
    if (!existing) continue;
    const stepIds = new Set(existing.steps.map((s) => s.id));
    const keptSteps = new Set(m.steps.map((s) => s.id).filter(Boolean));
    for (const s of m.steps) if (s.id && !stepIds.has(s.id)) throw new ApiError(404, "Étape introuvable");
    for (const s of existing.steps) {
      if (!keptSteps.has(s.id) && s._count.progress > 0) {
        throw new ApiError(409, `L'étape « ${s.label} » a déjà été cochée : archivez-la plutôt que de la supprimer.`);
      }
    }
    // Coches du jalon lui-même (sans étape) : total du jalon moins celles de ses étapes.
    const simpleUsed = existing._count.progress > stepsUsed(existing);
    if (simpleUsed && m.steps.length > 0) {
      throw new ApiError(409, `« ${m.label} » a déjà été coché comme jalon simple : créez un autre jalon pour le suivre par étapes.`);
    }
  }

  const now = new Date();
  await prisma.$transaction(async (tx) => {
    const removed = current.filter((m) => !kept.has(m.id)).map((m) => m.id);
    if (removed.length > 0) await tx.journeyMilestone.deleteMany({ where: { id: { in: removed } } });
    for (const [position, m] of input.milestones.entries()) {
      const data = {
        label: m.label,
        description: m.description,
        position,
        editors: m.editors,
        minSteps: m.steps.length > 0 ? m.minSteps : null,
        archivedAt: m.archived ? (byId.get(m.id ?? "")?.archivedAt ?? now) : null,
      };
      const milestoneId = m.id
        ? (await tx.journeyMilestone.update({ where: { id: m.id }, data })).id
        : (await tx.journeyMilestone.create({ data: { ...data, churchId } })).id;
      const existingSteps = byId.get(m.id ?? "")?.steps ?? [];
      const keptSteps = new Set(m.steps.map((s) => s.id).filter(Boolean));
      const gone = existingSteps.filter((s) => !keptSteps.has(s.id)).map((s) => s.id);
      if (gone.length > 0) await tx.journeyMilestoneStep.deleteMany({ where: { id: { in: gone } } });
      for (const [i, s] of m.steps.entries()) {
        const before = existingSteps.find((e) => e.id === s.id);
        const stepData = { label: s.label, description: s.description, position: i, archivedAt: s.archived ? (before?.archivedAt ?? now) : null };
        if (s.id) await tx.journeyMilestoneStep.update({ where: { id: s.id }, data: stepData });
        else await tx.journeyMilestoneStep.create({ data: { ...stepData, milestoneId } });
      }
    }
  });
}

/** Avancement de plusieurs personnes, indexé par dossier. */
export async function progressByJourney(journeyIds: readonly string[]): Promise<Map<string, JourneyProgressRow[]>> {
  const rows = await prisma.journeyProgress.findMany({
    where: { journeyId: { in: [...journeyIds] } },
    select: { journeyId: true, key: true, reachedAt: true },
  });
  const map = new Map<string, JourneyProgressRow[]>();
  for (const r of rows) map.set(r.journeyId, [...(map.get(r.journeyId) ?? []), { key: r.key, reachedAt: r.reachedAt }]);
  return map;
}

/**
 * Coche (date à maintenant) ou décoche un jalon simple ou une étape. Le jalon doit être actif,
 * de l'église du dossier ; une étape, active et de ce jalon. Rend l'avancement complet du dossier.
 */
export async function setJourneyProgress(
  journeyId: string,
  churchId: string,
  input: { milestoneId: string; stepId?: string | null; reached: boolean },
  byId: string | null,
  now: Date = new Date()
): Promise<JourneyProgressRow[]> {
  const milestone = await prisma.journeyMilestone.findFirst({
    where: { id: input.milestoneId, churchId, archivedAt: null },
    include: { steps: { where: { archivedAt: null }, select: { id: true } } },
  });
  if (!milestone) throw new ApiError(404, "Jalon introuvable");
  const stepId = input.stepId ?? null;
  if (milestone.steps.length > 0 && !stepId) throw new ApiError(400, "Choisissez l'étape à cocher");
  if (stepId && !milestone.steps.some((s) => s.id === stepId)) throw new ApiError(404, "Étape introuvable");
  const key = stepId ?? milestone.id;
  if (input.reached) {
    await prisma.journeyProgress.upsert({
      where: { journeyId_key: { journeyId, key } },
      create: { journeyId, milestoneId: milestone.id, stepId, key, reachedAt: now, byId },
      update: {},
    });
  } else {
    await prisma.journeyProgress.deleteMany({ where: { journeyId, key } });
  }
  return (await progressByJourney([journeyId])).get(journeyId) ?? [];
}

/** Statistiques du suivi (spec 102), sans donnée nominative : par jalon, puis par mois d'ouverture. */
export async function journeyStats(churchId: string): Promise<{ total: number; stats: MilestoneStat[]; cohorts: JourneyCohort[] }> {
  const [milestones, journeys] = await Promise.all([
    listJourneyMilestones(churchId),
    prisma.personJourney.findMany({
      where: { churchId },
      select: { createdAt: true, progress: { select: { key: true, reachedAt: true } } },
    }),
  ]);
  return { total: journeys.length, stats: milestoneStats(milestones, journeys), cohorts: journeyCohorts(milestones, journeys) };
}
