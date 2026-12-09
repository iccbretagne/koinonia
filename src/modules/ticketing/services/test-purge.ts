import { createHash } from "node:crypto";
import type { Prisma } from "@/generated/prisma/client";
import { ApiError } from "@/lib/errors";

/**
 * Purge des réservations de test d'un événement (spec 099) : supprime toutes les données
 * d'inscription (réservations, participants, options réservées, paiements, passages, ventes sur
 * place) et remet les compteurs stockés à leur valeur initiale. Places, stocks et présences sont
 * calculés à la lecture : ils repartent d'eux-mêmes. Le paramétrage, l'équipe, le site et le
 * visuel du billet ne sont jamais touchés.
 */

async function db() {
  return (await import("@/lib/prisma")).prisma;
}

type Tx = Prisma.TransactionClient;

export interface TestPurgeCounts {
  bookings: number;
  participants: number;
  items: number;
  deliveredItems: number;
  payments: number;
  confirmedAmount: number;
  passages: number;
  staffPassages: number;
  onsiteSales: number;
  onsiteAmount: number;
}

const cents = (n: unknown) => Math.round(Number(n ?? 0) * 100) / 100;

async function readState(tx: Tx, eventId: string) {
  const event = await tx.ticketingEvent.findUnique({
    where: { id: eventId },
    select: { id: true, churchId: true, slug: true, title: true, status: true, purgedAt: true, nextReference: true, seatsAlertSent: true, capacityAlertLevel: true },
  });
  if (!event) throw new ApiError(404, "Événement introuvable");
  const where = { eventId };
  const [bookings, participants, items, deliveredItems, payments, confirmed, passages, staffPassages, onsiteSales, onsite, paymentStates, lastPassage, lastSale] =
    await Promise.all([
      tx.ticketingBooking.findMany({
        where,
        orderBy: { createdAt: "asc" },
        select: { id: true, reference: true, contactName: true, status: true, createdAt: true, _count: { select: { participants: true } } },
      }),
      tx.ticketingParticipant.count({ where }),
      tx.ticketingItem.count({ where: { booking: where } }),
      tx.ticketingItem.count({ where: { booking: where, deliveredQty: { gt: 0 } } }),
      tx.ticketingPayment.count({ where }),
      tx.ticketingPayment.aggregate({ where: { ...where, status: "CONFIRMED" }, _sum: { amount: true } }),
      tx.ticketingPassage.count({ where }),
      tx.ticketingPassage.count({ where: { ...where, subject: "STAFF" } }),
      tx.ticketingOnsiteSale.count({ where }),
      tx.ticketingOnsiteSale.aggregate({ where, _sum: { amount: true } }),
      tx.ticketingPayment.findMany({ where, orderBy: { id: "asc" }, select: { id: true, status: true } }),
      tx.ticketingPassage.findFirst({ where, orderBy: { receivedAt: "desc" }, select: { receivedAt: true } }),
      tx.ticketingOnsiteSale.findFirst({ where, orderBy: { soldAt: "desc" }, select: { soldAt: true } }),
    ]);
  const counts: TestPurgeCounts = {
    bookings: bookings.length,
    participants,
    items,
    deliveredItems,
    payments,
    confirmedAmount: cents(confirmed._sum.amount),
    passages,
    staffPassages,
    onsiteSales,
    onsiteAmount: cents(onsite._sum.amount),
  };
  // Empreinte : tout ajout, changement d'état ou synchronisation depuis l'aperçu la change.
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        counts,
        nextReference: event.nextReference,
        bookings: bookings.map((b) => [b.id, b.status, b._count.participants]),
        payments: paymentStates.map((p) => [p.id, p.status]),
        lastPassage: lastPassage?.receivedAt ?? null,
        lastSale: lastSale?.soldAt ?? null,
      })
    )
    .digest("hex");
  return { event, bookings, counts, fingerprint };
}

/** Raison pour laquelle l'événement ne se purge pas, ou `null`. */
function blocker(state: Awaited<ReturnType<typeof readState>>): string | null {
  if (state.event.status === "ARCHIVED" || state.event.purgedAt) return "Un événement clôturé ne se purge pas : ses données suivent la durée de conservation.";
  const { counts, event } = state;
  const empty = Object.values(counts).every((n) => n === 0);
  const countersClean = event.nextReference === 1 && !event.seatsAlertSent && event.capacityAlertLevel === 0;
  if (empty && countersClean) return "Rien à purger : l'événement n'a aucune réservation ni donnée de terrain.";
  return null;
}

const normalize = (s: string) => s.trim().toLowerCase();

/** Aperçu (ne modifie rien) : ce qui sera supprimé, remis à zéro, et le texte à recopier. */
export async function previewTestPurge(eventId: string) {
  const prisma = await db();
  const state = await readState(prisma as unknown as Tx, eventId);
  const reason = blocker(state);
  return {
    eventId,
    title: state.event.title,
    purgeable: reason === null,
    reason,
    counts: state.counts,
    resets: {
      nextReference: state.event.nextReference,
      seatsAlertSent: state.event.seatsAlertSent,
      capacityAlertLevel: state.event.capacityAlertLevel,
    },
    bookings: state.bookings.map((b) => ({
      reference: b.reference,
      contactName: b.contactName,
      participants: b._count.participants,
      status: b.status,
      createdAt: b.createdAt,
    })),
    confirmText: state.event.slug,
    fingerprint: state.fingerprint,
  };
}

export type TestPurgePreview = Awaited<ReturnType<typeof previewTestPurge>>;

/**
 * Purge en une transaction. La ligne de l'événement est verrouillée d'abord (comme à la création
 * d'une réservation) : une inscription concurrente passe avant (empreinte changée ⇒ refus) ou
 * après (elle reprend la référence n° 1).
 */
export async function purgeTestBookings(eventId: string, actorId: string, input: { fingerprint: string; confirmText: string }) {
  const prisma = await db();
  const { counts, churchId } = await prisma.$transaction(async (tx) => {
    await tx.ticketingEvent.update({ where: { id: eventId }, data: { updatedAt: new Date() } });
    const state = await readState(tx, eventId);
    const reason = blocker(state);
    if (reason) throw new ApiError(409, reason);
    if (normalize(input.confirmText) !== normalize(state.event.slug)) {
      throw new ApiError(400, `Recopiez « ${state.event.slug} » pour confirmer.`);
    }
    if (input.fingerprint !== state.fingerprint) throw new ApiError(409, "Les données ont changé depuis l'aperçu : refaites l'aperçu.");

    const where = { eventId };
    await tx.ticketingOnsiteSale.deleteMany({ where });
    await tx.ticketingPassage.deleteMany({ where });
    await tx.ticketingPayment.deleteMany({ where });
    await tx.ticketingItem.deleteMany({ where: { booking: where } });
    await tx.ticketingParticipant.deleteMany({ where });
    await tx.ticketingBooking.deleteMany({ where });
    await tx.ticketingEvent.update({
      where: { id: eventId },
      data: { nextReference: 1, seatsAlertSent: false, capacityAlertLevel: 0, testPurgedAt: new Date() },
    });
    return { counts: state.counts, churchId: state.event.churchId };
  });

  // Nombres seulement : aucun nom, aucune coordonnée des personnes inscrites.
  const { logAudit } = await import("@/lib/audit");
  await logAudit({ userId: actorId, churchId, action: "DELETE", entityType: "TicketingEvent", entityId: eventId, details: { testPurge: counts } });
  return { counts };
}
