import { paths } from "@/lib/paths";
import type { BookshopAccess } from "./auth";

/** Capacités de la librairie (spec 097), résolues par `getBookshopAccess`. */
export type BookshopCapability = "view" | "sell" | "manage" | "treasury" | "order";

export type BookshopScreen =
  | "caisse"
  | "scanner"
  | "catalogue"
  | "stock"
  | "ventes"
  | "reservations"
  | "commandes"
  | "tresorerie"
  | "statistiques"
  | "parametres";

interface ScreenDef {
  readonly title: string;
  readonly href: () => string;
  /** Lot de la spec 097 qui remplit l'écran. */
  readonly lot: number;
  readonly can: (access: Pick<BookshopAccess, BookshopCapability>) => boolean;
}

/**
 * Sous-écrans de la librairie, dans l'ordre des cartes de l'accueil, avec la capacité qui les
 * ouvre. La carte et la garde de la page lisent cette même table : une carte affichée ouvre
 * toujours un écran autorisé.
 */
export const BOOKSHOP_SCREENS: Readonly<Record<BookshopScreen, ScreenDef>> = {
  caisse: { title: "Caisse", href: () => paths.bookshop.caisse(), lot: 3, can: (a) => a.sell },
  scanner: { title: "Scanner", href: () => paths.bookshop.scanner(), lot: 6, can: (a) => a.sell },
  catalogue: { title: "Catalogue", href: () => paths.bookshop.catalogue(), lot: 1, can: (a) => a.view },
  stock: { title: "Stock", href: () => paths.bookshop.stock(), lot: 1, can: (a) => a.view },
  ventes: { title: "Ventes", href: () => paths.bookshop.ventes(), lot: 3, can: (a) => a.view },
  reservations: { title: "Réservations", href: () => paths.bookshop.reservations(), lot: 5, can: (a) => a.sell },
  commandes: { title: "Commandes", href: () => paths.bookshop.commandes(), lot: 7, can: (a) => a.manage || a.order },
  tresorerie: { title: "Trésorerie", href: () => paths.bookshop.tresorerie(), lot: 4, can: (a) => a.treasury },
  statistiques: { title: "Statistiques", href: () => paths.bookshop.statistiques(), lot: 4, can: (a) => a.view },
  parametres: { title: "Paramètres", href: () => paths.bookshop.parametres(), lot: 1, can: (a) => a.manage },
};

/** Cartes de l'accueil « Librairie » accessibles à ce compte, dans l'ordre fixe de la table. */
export function bookshopCards(access: Pick<BookshopAccess, BookshopCapability>): { href: string; title: string }[] {
  return (Object.values(BOOKSHOP_SCREENS) as ScreenDef[])
    .filter((s) => s.can(access))
    .map((s) => ({ href: s.href(), title: s.title }));
}
