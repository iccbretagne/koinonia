import { describe, it, expect } from "vitest";
import { BOOKSHOP_SCREENS, bookshopCards, type BookshopCapability } from "../space";

type Caps = Record<BookshopCapability, boolean>;
const caps = (on: Partial<Caps>): Caps => ({ view: false, sell: false, manage: false, treasury: false, order: false, ...on });
const titles = (c: Caps) => bookshopCards(c).map((card) => card.title);

describe("cartes de l'accueil Librairie (spec 097, lot 0)", () => {
  it("toutes les cartes, dans l'ordre, pour l'Admin", () => {
    expect(titles(caps({ view: true, sell: true, manage: true, treasury: true, order: true }))).toEqual([
      "Caisse", "Scanner", "Catalogue", "Stock", "Ventes", "Réservations", "Commandes", "Trésorerie", "Statistiques", "Paramètres",
    ]);
  });

  it("Secrétaire : consultation et commandes", () => {
    expect(titles(caps({ view: true, order: true }))).toEqual(["Catalogue", "Stock", "Ventes", "Commandes", "Statistiques"]);
  });

  it("Comptable : consultation et trésorerie", () => {
    expect(titles(caps({ view: true, treasury: true }))).toEqual(["Catalogue", "Stock", "Ventes", "Trésorerie", "Statistiques"]);
  });

  it("membre de l'équipe : caisse, scanner, consultation, réservations, commandes — ni trésorerie ni paramètres", () => {
    expect(titles(caps({ view: true, sell: true, order: true }))).toEqual([
      "Caisse", "Scanner", "Catalogue", "Stock", "Ventes", "Réservations", "Commandes", "Statistiques",
    ]);
  });

  it("aucune capacité, aucune carte", () => {
    expect(bookshopCards(caps({}))).toEqual([]);
  });

  it("chaque carte mène à un écran de la librairie dont la garde l'autorise", () => {
    const all = caps({ view: true, sell: true, manage: true, treasury: true, order: true });
    for (const def of Object.values(BOOKSHOP_SCREENS)) {
      expect(def.href().startsWith("/ressources/librairie/")).toBe(true);
      expect(def.can(all)).toBe(true);
    }
    // Une seule capacité : chaque carte affichée est autorisée par la même table.
    for (const cap of ["view", "sell", "manage", "treasury", "order"] as BookshopCapability[]) {
      const only = caps({ [cap]: true });
      for (const card of bookshopCards(only)) {
        const def = Object.values(BOOKSHOP_SCREENS).find((d) => d.href() === card.href)!;
        expect(def.can(only)).toBe(true);
      }
    }
  });
});
