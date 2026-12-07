import type { Prisma } from "@/generated/prisma/client";
import { planningBus } from "../bus";
import { collectEventChangeNotices, emptyEventChangeNotices, type EventChangeNotices } from "./event-change-notices";

type TxClient = Prisma.TransactionClient;

interface DeleteEventsCtx {
  tx: TxClient;
  churchId: string;
  userId?: string;
}

/**
 * Garde chaque série rattachée à un parent existant (issue #849) : quand des événements quittent
 * leur série (suppression, « Retirer de la série »), toute série dont le **parent** part promeut
 * sa prochaine occurrence restante (par date) en parent, avec la règle de récurrence, et y
 * rattache les autres. Une seule occurrence restante devient indépendante. Sans cela, les
 * occurrences gardaient l'identifiant d'un parent disparu (`seriesId` n'a pas de clé étrangère) et
 * « Série » menait à une page introuvable.
 *
 * Doit être appelé dans la transaction, **avant** de supprimer ou de détacher `leavingIds`.
 */
export async function promoteSeriesSuccessors(tx: TxClient, leavingIds: string[]): Promise<void> {
  if (leavingIds.length === 0) return;
  const parents = await tx.event.findMany({
    where: { id: { in: leavingIds }, isRecurrenceParent: true },
    select: { id: true, recurrenceRule: true },
  });
  for (const parent of parents) {
    const remaining = await tx.event.findMany({
      where: { seriesId: parent.id, id: { notIn: leavingIds } },
      select: { id: true },
      orderBy: [{ date: "asc" }, { id: "asc" }],
    });
    if (remaining.length === 0) continue;
    const [successor, ...others] = remaining;
    if (others.length === 0) {
      await tx.event.update({ where: { id: successor.id }, data: { seriesId: null, recurrenceRule: null, isRecurrenceParent: false } });
      continue;
    }
    await tx.event.update({
      where: { id: successor.id },
      data: { seriesId: null, isRecurrenceParent: true, recurrenceRule: parent.recurrenceRule ?? undefined },
    });
    await tx.event.updateMany({ where: { id: { in: others.map((o) => o.id) } }, data: { seriesId: successor.id } });
  }
}

/**
 * Supprime un ou plusieurs événements en cascade.
 *
 * Doit être appelé dans une transaction Prisma existante.
 *
 * Ordre :
 * 1. Émet `planning:event:cancelled` pour chaque eventId (handlers cross-module
 *    nettoient leurs FK dans la même tx avant la suppression)
 * 2. Supprime les données planning-owned : Planning, TaskAssignment,
 *    EventDepartment, EventReport, AnnouncementEvent
 * 3. Supprime les Event
 *
 * Utiliser cette fonction pour toute suppression d'événement — API bulk delete
 * ET executor de demandes — afin de garantir la cohérence et les émissions bus.
 *
 * Retourne les notifications à envoyer aux personnes planifiées (spec 059), lues avant la
 * purge des plannings : l'appelant les envoie via `sendEventChangeNotices` après le commit.
 */
export async function deleteEvents(
  ctx: DeleteEventsCtx,
  eventIds: string[]
): Promise<EventChangeNotices> {
  if (eventIds.length === 0) return emptyEventChangeNotices();

  const notices = await collectEventChangeNotices(
    ctx.tx,
    ctx.churchId,
    eventIds.map((eventId) => ({ kind: "CANCELLED" as const, eventId })),
    { actorId: ctx.userId }
  );

  // 1. Émettre avant la suppression pour que les handlers cross-module
  //    (ex. discipleship) nettoient leurs FK dans la même transaction.
  for (const eventId of eventIds) {
    await planningBus.emit(
      "planning:event:cancelled",
      { tx: ctx.tx, churchId: ctx.churchId, userId: ctx.userId },
      { eventId, churchId: ctx.churchId, cancelledById: ctx.userId ?? "system" }
    );
  }

  // 2. Cleanup planning-owned (ordre FK : enfants avant parents)
  const eventDeptIds = (
    await ctx.tx.eventDepartment.findMany({
      where: { eventId: { in: eventIds } },
      select: { id: true },
    })
  ).map((ed) => ed.id);

  if (eventDeptIds.length > 0) {
    await ctx.tx.planning.deleteMany({ where: { eventDepartmentId: { in: eventDeptIds } } });
    await ctx.tx.eventDepartment.deleteMany({ where: { id: { in: eventDeptIds } } });
  }

  await ctx.tx.taskAssignment.deleteMany({ where: { eventId: { in: eventIds } } });
  await ctx.tx.eventReport.deleteMany({ where: { eventId: { in: eventIds } } });
  await ctx.tx.announcementEvent.deleteMany({ where: { eventId: { in: eventIds } } });

  // 3. Une série dont le parent est supprimé garde un parent (issue #849).
  await promoteSeriesSuccessors(ctx.tx, eventIds);

  // 4. Supprimer les events (FK propres grâce aux étapes précédentes)
  await ctx.tx.event.deleteMany({ where: { id: { in: eventIds } } });

  return notices;
}
