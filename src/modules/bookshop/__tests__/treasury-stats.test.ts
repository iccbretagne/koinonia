import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { libraryBalances, treasuryOverview, saveDailySync } = await import("../services/treasury");
const { bookshopStats, resolvePeriod, statsWorkbook } = await import("../services/stats");

describe("trésorerie de la librairie (spec 097, lot 4)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("solde par canal : ventes + écarts + apports − remises − reversements payés depuis la caisse", () => {
    expect(
      libraryBalances({
        payments: { CASH: 50000, WERO: 12000, CARD: 9000 },
        discrepancies: -500,
        movements: [
          { type: "REMIT", channel: "CASH", cents: 30000 },
          { type: "TOP_UP", channel: "CASH", cents: 5000 },
          { type: "REMIT", channel: "WERO", cents: 10000 },
        ],
        settledFromCash: { CASH: 4000, TRANSFER: 7000 },
      })
    ).toEqual({ CASH: 50000 - 500 - 30000 + 5000 - 4000, WERO: 2000 });
  });

  it("dû par origine = part figée des ventes − reversements ; journées avec lien Metanoia", async () => {
    prismaMock.bookshopSalePayment.groupBy.mockResolvedValue([{ method: "CASH", _sum: { amount: 30 } }]);
    prismaMock.bookshopCashSession.aggregate.mockResolvedValue({ _sum: { discrepancy: null } });
    prismaMock.bookshopCashMovement.groupBy.mockResolvedValue([]);
    prismaMock.bookshopSettlement.groupBy.mockResolvedValueOnce([]).mockResolvedValueOnce([{ originId: "cr", _sum: { amount: 4 } }]);
    prismaMock.bookshopSaleAllocation.groupBy.mockResolvedValue([{ originId: "cr", _sum: { due: 9 } }]);
    prismaMock.bookshopOrigin.findMany.mockResolvedValue([{ id: "cr", name: "Cité Royale", kind: "CONSIGNMENT", archivedAt: null }]);
    prismaMock.bookshopSettlement.findMany.mockResolvedValue([]);
    prismaMock.bookshopCashMovement.findMany.mockResolvedValue([]);
    prismaMock.bookshopSale.findMany.mockResolvedValue([{ createdAt: new Date("2026-11-29T10:00:00Z"), total: 30, payments: [{ method: "CASH", amount: 30 }] }]);
    prismaMock.bookshopDailySync.findMany.mockResolvedValue([{ date: new Date("2026-11-29T00:00:00Z"), externalRef: "V-12", externalUrl: null, note: null }]);
    const t = await treasuryOverview("c1", { now: new Date("2026-12-01T10:00:00Z") });
    expect(t.balances).toEqual({ CASH: 30, WERO: 0 });
    expect(t.origins).toEqual([{ id: "cr", name: "Cité Royale", kind: "CONSIGNMENT", archived: false, due: 9, settled: 4, remaining: 5 }]);
    expect(t.days).toEqual([{ date: "2026-11-29", count: 1, revenue: 30, byMethod: { CASH: 30 }, sync: { externalRef: "V-12", externalUrl: null, note: null } }]);
  });

  it("lien Metanoia vide : supprimé", async () => {
    await saveDailySync("c1", "2026-11-29", { externalRef: null, externalUrl: null, note: null }, "u1");
    expect(prismaMock.bookshopDailySync.deleteMany).toHaveBeenCalled();
    expect(prismaMock.bookshopDailySync.upsert).not.toHaveBeenCalled();
  });
});

describe("statistiques de la librairie (spec 097, lot 4)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("période par défaut : les 30 derniers jours, jours de Paris", () => {
    const p = resolvePeriod({}, new Date("2026-12-01T23:30:00Z"));
    expect(p).toMatchObject({ from: "2026-11-03", to: "2026-12-02" });
    expect(p.start.toISOString()).toBe("2026-11-02T23:00:00.000Z");
  });

  it("CA net avoirs déduits, typologie sur les ventes seules, stock dormant", async () => {
    prismaMock.bookshopSale.findMany.mockResolvedValue([
      { createdAt: new Date("2026-11-29T10:00:00Z"), total: 30, refundOfId: null, buyerGender: "FEMALE", buyerAge: null, buyerStar: true, payments: [{ method: "CASH", amount: 30 }], lines: [{ bookId: "b1", quantity: 2, total: 30, book: { title: "A", code: null } }] },
      { createdAt: new Date("2026-11-30T10:00:00Z"), total: -15, refundOfId: "s1", buyerGender: null, buyerAge: null, buyerStar: null, payments: [{ method: "CASH", amount: -15 }], lines: [{ bookId: "b1", quantity: -1, total: -15, book: { title: "A", code: null } }] },
    ]);
    prismaMock.bookshopOrigin.findMany.mockResolvedValue([]);
    prismaMock.bookshopSaleAllocation.groupBy.mockResolvedValueOnce([]).mockResolvedValueOnce([{ bookId: "b1", _sum: { quantity: 1 } }]);
    prismaMock.bookshopReceipt.groupBy.mockResolvedValue([]);
    prismaMock.bookshopAdjustment.groupBy.mockResolvedValue([]);
    prismaMock.bookshopBook.findMany.mockResolvedValue([]);
    prismaMock.bookshopSale.findFirst.mockResolvedValue({ createdAt: new Date("2025-09-06T22:30:00Z") } as never);
    const s = await bookshopStats("c1", { du: "2026-11-01", au: "2026-11-30" }, new Date("2026-12-01T10:00:00Z"));
    // « Depuis le début » (lot 8a) : jour de Paris de la première vente.
    expect(s.firstSaleDay).toBe("2025-09-07");
    expect(s.summary).toEqual({ revenue: 15, refunds: 15, sales: 1, basket: 15 });
    expect(s.books).toEqual([{ bookId: "b1", title: "A", code: null, quantity: 1, revenue: 15 }]);
    expect(s.typology.gender.map((g) => g.key)).toEqual(["FEMALE"]);
    expect((await statsWorkbook(s)).length).toBeGreaterThan(1000);
  });
});
