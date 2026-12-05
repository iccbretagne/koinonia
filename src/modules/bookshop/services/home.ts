/**
 * Carte « Librairie » de l'Accueil (spec 097, lot 8d) : l'état de la caisse et ce qui attend une
 * action. Chaque compte n'est lu que si la capacité de l'écran qu'il ouvre est là (mêmes règles
 * que `BOOKSHOP_SCREENS`) : la carte ne montre jamais un nombre d'un écran interdit.
 */
import { prisma } from "@/lib/prisma";
import type { BookshopAccess } from "../auth";
import { bookshopImportState } from "./import-mode";

export interface BookshopHomeSummary {
  /** `sell` : caisse ouverte (heure d'ouverture) ; `null` si fermée ou sans `sell`. */
  readonly openSession: { readonly openedAt: string } | null;
  /**
   * Tient la caisse : équipe Librairie avec `sell`. Un Admin qui vend par sa permission ne voit la
   * caisse que lorsqu'elle est ouverte, pour ne pas porter une carte à chaque visite.
   */
  readonly cashier: boolean;
  /** Mode reprise : aucun geste d'écriture n'est proposé. */
  readonly writable: boolean;
  readonly reservations: number;
  readonly orders: number;
  readonly adjustments: number;
  readonly sessionsToValidate: number;
}

const none = Promise.resolve(0);

export async function bookshopHomeSummary(churchId: string, access: BookshopAccess): Promise<BookshopHomeSummary> {
  const [open, reservations, orders, adjustments, sessionsToValidate, state] = await Promise.all([
    access.sell
      ? prisma.bookshopCashSession.findFirst({ where: { churchId, status: "OPEN" }, select: { openedAt: true } })
      : Promise.resolve(null),
    access.sell ? prisma.bookshopReservation.count({ where: { churchId, status: "PENDING" } }) : none,
    access.manage
      ? prisma.bookshopOrder.count({ where: { supplierChurchId: churchId, status: { in: ["SENT", "RECEIVED", "PREPARING"] } } })
      : none,
    access.manage ? prisma.bookshopAdjustment.count({ where: { churchId, status: "PENDING" } }) : none,
    access.manage ? prisma.bookshopCashSession.count({ where: { churchId, status: "CLOSED" } }) : none,
    bookshopImportState(churchId),
  ]);
  return {
    openSession: open ? { openedAt: open.openedAt.toISOString() } : null,
    cashier: access.sell && access.team,
    writable: !state.importing,
    reservations,
    orders,
    adjustments,
    sessionsToValidate,
  };
}

/** Rien à montrer : ni caisse à tenir, ni action en attente. */
export function isBookshopHomeEmpty(s: BookshopHomeSummary): boolean {
  return !s.cashier && !s.openSession && s.reservations + s.orders + s.adjustments + s.sessionsToValidate === 0;
}
