import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { parseValues, parseElib } = await import("../services/elib/parse");
const map = await import("../services/elib/map");
const { importElib, ImportRefused } = await import("../services/elib/apply");
const { assertBookshopWritable, importBannerText } = await import("../services/import-mode");

/** Jeu fictif : une origine, deux livres, une vente réglée, un reversement. */
const SQL = [
  "INSERT INTO `owners` (`id`, `name`, `kind`, `reverse_pct`, `priority`) VALUES (1, 'Éditions d\\'Ouest', 'depot', 70, 1);",
  "INSERT INTO `books` (`id`, `code`, `title`, `volume`, `price`, `is_pack`, `active`) VALUES (1, '978-1', 'Livre A', '2', 10.5, 0, 1);",
  "INSERT INTO `books` (`id`, `code`, `title`, `volume`, `price`, `is_pack`, `active`) VALUES (2, NULL, 'Livre ''B''', NULL, 8, FALSE, TRUE);",
  "INSERT INTO `lots` (`id`, `book_id`, `owner_id`, `date`, `qty_in`, `reverse_pct`) VALUES (1, 1, 1, '2026-01-04', 5, 70);",
  "INSERT INTO `sales` (`id`, `date`, `user_name`, `gender`, `age_group`, `is_star`) VALUES (1, '2026-01-04', 'Paul', 'Homme', 'Jeune adulte', 0);",
  "INSERT INTO `sale_lines` (`id`, `sale_id`, `book_id`, `qty`, `unit_price`) VALUES (1, 1, 1, 2, 10.5);",
  "INSERT INTO `allocations` (`id`, `line_id`, `book_id`, `lot_id`, `owner_id`, `qty`, `revenue`, `due`, `date`) VALUES (1, 1, 1, 1, 1, 2, 21, 14.7, '2026-01-04');",
  "INSERT INTO `sale_payments` (`id`, `sale_id`, `payment`, `amount`) VALUES (1, 1, 'Espèces', 21);",
  "INSERT INTO `settlements` (`id`, `owner_id`, `date`, `amount`) VALUES (1, 1, '2026-01-10', 10);",
].join("\n");

describe("lecture du dump eLib", () => {
  it("lit chaînes échappées, NULL, booléens et nombres", () => {
    expect(parseValues("1, 'l\\'a', 'b''c', NULL, TRUE, -2.5")).toEqual([1, "l'a", "b'c", null, 1, -2.5]);
  });

  it("construit les données typées", () => {
    const d = parseElib(SQL);
    expect(d.owners).toEqual([{ id: 1, name: "Éditions d'Ouest", kind: "depot", reversePct: 70, priority: 1 }]);
    expect(d.books.map((b) => [b.title, b.code, b.isPack])).toEqual([["Livre A", "978-1", false], ["Livre 'B'", null, false]]);
    expect(d.allocations[0]).toMatchObject({ lineId: 1, ownerId: 1, due: 14.7 });
  });
});

describe("correspondances eLib → Koinonia", () => {
  it("traduit origine, moyen de paiement, âge et genre", () => {
    expect(map.originKind("locale")).toBe("OWN");
    expect(map.originKind("maison_mere")).toBe("CONSIGNMENT");
    expect(map.paymentMethod("Espèces")).toBe("CASH");
    expect(map.paymentMethod("CB")).toBe("CARD");
    expect(map.buyerAge("Jeune adulte")).toBe("YOUNG_ADULT");
    expect(map.buyerAge("Adulte")).toBe("ADULT");
    expect(map.buyerGender("Femme")).toBe("FEMALE");
    expect(map.buyerGender("")).toBeNull();
    expect(map.buyerGender("Couple")).toBe("COUPLE");
    expect(map.buyerGender("Famille")).toBe("COUPLE");
    expect(map.buyerAge("Enfant / Ado")).toBe("UNDER_18");
    expect(map.bookTitle("Livre", "2")).toBe("Livre — Tome 2");
    expect(map.bookVolume("2")).toBe("2");
    expect(map.bookVolume("Tome 3")).toBe("3");
    expect(map.bookVolume(" AT+NT ")).toBe("AT+NT");
    expect(map.bookVolume("")).toBeNull();
    expect(map.bookVolume(null)).toBeNull();
  });
});

describe("contrôles", () => {
  it("un code partagé est gardé par chaque livre et signalé sans bloquer", () => {
    const d = parseElib(SQL);
    d.books[1].code = "978-1";
    const { keep, anomalies } = map.codeOwners(d);
    expect(keep.get(1)).toBe("9781");
    expect(keep.get(2)).toBe("9781");
    expect(anomalies).toEqual([expect.objectContaining({ blocking: false, code: "SHARED_CODE" })]);
  });

  it("une vente dont les paiements ne couvrent pas les lignes est bloquante", () => {
    const d = parseElib(SQL);
    d.payments[0].amount = 20;
    expect(map.sourceAnomalies(d)).toContainEqual(expect.objectContaining({ blocking: true, code: "PAYMENT_MISMATCH" }));
  });

  it("chiffres identiques ⇒ conforme ; un écart de stock ⇒ non conforme", () => {
    const d = parseElib(SQL);
    const f = map.sourceFigures(d);
    expect(f.stock.get("1|1")).toBe(3);
    expect(f.remaining.get("1")).toBe(470);
    const names = { book: String, origin: String };
    expect(map.compareFigures(f, map.sourceFigures(d), [], [], names).ok).toBe(true);
    const other = map.sourceFigures(d);
    other.stock.set("1|1", 2);
    const r = map.compareFigures(f, other, [], [], names);
    expect(r.ok).toBe(false);
    expect(r.differences[0]).toContain("Stock");
  });

  it("repère les montants à plus de deux décimales", () => {
    const d = parseElib(SQL);
    d.allocations[0].due = 11.11111111111111;
    expect(map.roundingDiffs(d).length).toBeGreaterThan(0);
  });
});

describe("reprise dans une église", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(((fn: (tx: typeof prismaMock) => unknown) => fn(prismaMock)) as never);
  });

  it("refuse après la bascule", async () => {
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ importStatus: "SWITCHED" } as never);
    await expect(importElib(prismaMock as never, "c1", parseElib(SQL), { apply: true })).rejects.toBeInstanceOf(ImportRefused);
    expect(prismaMock.bookshopBook.deleteMany).not.toHaveBeenCalled();
  });

  it("refuse d'écraser une librairie déjà utilisée sans --purge-existing", async () => {
    prismaMock.bookshopSettings.findUnique.mockResolvedValue(null);
    prismaMock.bookshopBook.count.mockResolvedValue(3);
    prismaMock.bookshopOrigin.count.mockResolvedValue(0);
    prismaMock.bookshopSale.count.mockResolvedValue(0);
    await expect(importElib(prismaMock as never, "c1", parseElib(SQL), { apply: true })).rejects.toThrow(/--purge-existing/);
    expect(prismaMock.bookshopBook.deleteMany).not.toHaveBeenCalled();
  });
});

describe("mode reprise", () => {
  it("refuse toute écriture pendant la reprise (409)", async () => {
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ importStatus: "IMPORTING" } as never);
    await expect(assertBookshopWritable("c1")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("laisse écrire une librairie active", async () => {
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ importStatus: "SWITCHED" } as never);
    await expect(assertBookshopWritable("c1")).resolves.toBeUndefined();
    prismaMock.bookshopSettings.findUnique.mockResolvedValue(null);
    await expect(assertBookshopWritable("c1")).resolves.toBeUndefined();
  });
});

describe("bandeau de la reprise (lot 8a)", () => {
  it("dit en clair ce qui reste à corriger avant la bascule", () => {
    expect(importBannerText(null)).toBeNull();
    expect(importBannerText({ ok: true, differences: 0, blocking: 0, warnings: 2 })).toBe("Données conformes, prêtes pour la bascule.");
    expect(importBannerText({ ok: false, differences: 0, blocking: 1, warnings: 0 })).toBe("1 point à corriger dans eLib avant la bascule.");
    expect(importBannerText({ ok: false, differences: 2, blocking: 1, warnings: 0 })).toBe("3 points à corriger dans eLib avant la bascule.");
  });
});
