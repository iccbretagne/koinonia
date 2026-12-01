import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { parisDateTime, parisParts } from "@/lib/paris-time";

export interface CreateMediaEventInput {
  churchId: string;
  name: string;
  /** Date telle que saisie (« AAAA-MM-JJ » ou ISO), stockée comme l'écran : `new Date(date)`. */
  date: string;
  description?: string | null;
  planningEventId?: string | null;
  createdById: string;
}

const eventInclude = {
  church: { select: { id: true, name: true } },
  createdBy: { select: { id: true, name: true, displayName: true } },
  planningEvent: { select: { id: true, title: true, type: true, date: true } },
} as const;

/**
 * Crée un événement médias (règle de l'écran, spec 095) : l'événement du planning lié doit
 * appartenir à la même église. Journalisé. Partagé par `POST /api/media-events` et l'assistant.
 */
export async function createMediaEvent(input: CreateMediaEventInput) {
  if (input.planningEventId) {
    const planningEvent = await prisma.event.findUnique({
      where: { id: input.planningEventId },
      select: { churchId: true },
    });
    if (planningEvent?.churchId !== input.churchId) {
      throw new ApiError(400, "Événement planning invalide ou hors périmètre");
    }
  }

  const event = await prisma.mediaEvent.create({
    data: {
      name: input.name,
      date: new Date(input.date),
      churchId: input.churchId,
      description: input.description ?? null,
      planningEventId: input.planningEventId ?? null,
      createdById: input.createdById,
    },
    include: eventInclude,
  });

  await logAudit({
    userId: input.createdById,
    churchId: input.churchId,
    action: "CREATE",
    entityType: "MediaEvent",
    entityId: event.id,
    details: { name: input.name },
  });

  return event;
}

/** Nom comparé sans casse ni espaces de bord. */
export function normalizeMediaEventName(name: string): string {
  return name.normalize("NFC").trim().toLocaleLowerCase("fr");
}

/** Jour à Paris (AAAA-MM-JJ) d'une date saisie (« AAAA-MM-JJ » gardé tel quel). */
export function mediaEventDayKey(date: string | Date): string {
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date)) return date;
  return parisParts(typeof date === "string" ? new Date(date) : date).day;
}

function nextDay(dayKey: string): string {
  const [y, m, d] = dayKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

/** Bornes [début, fin) d'un jour de Paris. */
export function parisDayRange(dayKey: string): { gte: Date; lt: Date } {
  return { gte: parisDateTime(dayKey, "00:00"), lt: parisDateTime(nextDay(dayKey), "00:00") };
}

/**
 * Événements médias existants de même nom (sans casse ni espaces de bord) et de même jour
 * (heure de Paris) que les candidats. Rend, pour chaque candidat, l'événement existant ou `null`.
 */
export async function findDuplicateMediaEvents(
  churchId: string,
  candidates: { name: string; date: string }[]
): Promise<({ id: string; name: string; date: Date } | null)[]> {
  if (candidates.length === 0) return [];
  const days = Array.from(new Set(candidates.map((c) => mediaEventDayKey(c.date))));
  const existing = await prisma.mediaEvent.findMany({
    where: { churchId, OR: days.map((d) => ({ date: parisDayRange(d) })) },
    select: { id: true, name: true, date: true },
  });
  return candidates.map((c) => {
    const day = mediaEventDayKey(c.date);
    const name = normalizeMediaEventName(c.name);
    return (
      existing.find((e) => parisParts(e.date).day === day && normalizeMediaEventName(e.name) === name) ?? null
    );
  });
}
