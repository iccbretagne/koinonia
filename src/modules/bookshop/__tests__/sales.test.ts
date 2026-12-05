import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { createSale, closeSession, listSales, countSalesOutsideSession } = await import("../services/sales");

const team = { id: "u-team", manage: false };
const KEY = "6f1c1f3e-8a4b-4c2d-9e3f-1a2b3c4d5e6f";
const book = { id: "b1", title: "Livre", price: 10, isPack: false, active: true, packItems: [] };
const input = (over: object = {}) => ({ idempotencyKey: KEY, lines: [{ bookId: "b1", quantity: 2, discountPct: 0 }], payments: [{ method: "CASH" as const, amount: 20 }], buyerGender: null, buyerAge: null, buyerStar: null, moment: null, note: null, reservationId: null, ...over });

function stock(available: number) {
  prismaMock.bookshopReceipt.groupBy.mockResolvedValue([{ bookId: "b1", originId: "o1", _sum: { quantity: available } }]);
  prismaMock.bookshopAdjustment.groupBy.mockResolvedValue([]);
  prismaMock.bookshopSaleAllocation.groupBy.mockResolvedValue([]);
  prismaMock.bookshopOrigin.findMany.mockResolvedValue([{ id: "o1", name: "Dépôt", priority: 1, reversePct: 30 }]);
  prismaMock.bookshopReceipt.findMany.mockResolvedValue([{ bookId: "b1", originId: "o1", quantity: available, reversePct: 30 }]);
}

describe("ventes de la librairie (spec 097, lot 3)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.bookshopSale.findUnique.mockResolvedValue(null);
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue({ id: "cs1" });
    prismaMock.bookshopBook.findMany.mockResolvedValue([book]);
  });

  it("sans session ouverte : 409", async () => {
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue(null);
    await expect(createSale("c1", input(), team)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("règlements différents du total : 400 ; livre retiré du catalogue : 409", async () => {
    await expect(createSale("c1", input({ payments: [{ method: "CASH", amount: 19.99 }] }), team)).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.bookshopBook.findMany.mockResolvedValue([{ ...book, active: false }]);
    await expect(createSale("c1", input(), team)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("stock insuffisant : 409, rien n'est créé", async () => {
    stock(1);
    await expect(createSale("c1", input(), team)).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.bookshopSale.create).not.toHaveBeenCalled();
  });

  it("vente enregistrée avec sa répartition (part due à l'origine), vendeur = compte connecté", async () => {
    stock(5);
    prismaMock.bookshopSale.create.mockResolvedValue({ id: "s1" });
    prismaMock.bookshopSale.findFirst.mockResolvedValue(null);
    await createSale("c1", input(), team).catch(() => undefined);
    const data = prismaMock.bookshopSale.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ sessionId: "cs1", sellerId: "u-team", total: 20 });
    expect(data.lines.create[0].allocations.create).toEqual([{ churchId: "c1", bookId: "b1", originId: "o1", quantity: 2, revenue: 20, reversePct: 30, due: 6 }]);
  });

  it("remise d'une réservation : passée « Remise » dans la transaction ; déjà close ⇒ 409", async () => {
    stock(5);
    prismaMock.bookshopSale.create.mockResolvedValue({ id: "s1" });
    prismaMock.bookshopSale.findFirst.mockResolvedValue(null);
    prismaMock.bookshopReservation.updateMany.mockResolvedValue({ count: 1 });
    await createSale("c1", input({ reservationId: "r1" }), team).catch(() => undefined);
    const call = prismaMock.bookshopReservation.updateMany.mock.calls[0][0];
    expect(call.where).toEqual({ id: "r1", churchId: "c1", status: { in: ["PENDING", "READY"] } });
    expect(call.data).toMatchObject({ status: "SERVED", saleId: "s1" });

    prismaMock.bookshopReservation.updateMany.mockResolvedValue({ count: 0 });
    await expect(createSale("c1", input({ reservationId: "r1" }), team)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("même clé d'idempotence : la vente existante est rendue, rien n'est recréé", async () => {
    prismaMock.bookshopSale.findUnique.mockResolvedValue({ id: "s1" });
    prismaMock.bookshopSale.findFirst.mockResolvedValue(null);
    await expect(createSale("c1", input(), team)).rejects.toMatchObject({ statusCode: 404 });
    expect(prismaMock.bookshopSale.create).not.toHaveBeenCalled();
  });

  it("clôture : un écart exige un motif", async () => {
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue({ id: "cs1", status: "OPEN", openingCash: 50, openedAt: new Date(), closedAt: null, validatedAt: null, countedCash: null, expectedCash: null, discrepancy: null, discrepancyReason: null, event: null, openedBy: null, closedBy: null, validatedBy: null });
    prismaMock.bookshopSale.groupBy.mockResolvedValue([]);
    prismaMock.bookshopSalePayment.findMany.mockResolvedValue([]);
    await expect(closeSession("c1", "cs1", { countedCash: 45, reason: null }, "u1")).rejects.toMatchObject({ statusCode: 400 });
  });

  it("liste les ventes hors session (reprise d'eLib, commandes) quand sessionId vaut null", async () => {
    prismaMock.bookshopSale.findMany.mockResolvedValue([]);
    await listSales("c1", { sessionId: null });
    expect(prismaMock.bookshopSale.findMany.mock.calls[0][0].where).toEqual({ churchId: "c1", sessionId: null });
    await listSales("c1");
    expect(prismaMock.bookshopSale.findMany.mock.calls[1][0].where).toEqual({ churchId: "c1" });
    prismaMock.bookshopSale.count.mockResolvedValue(95);
    await expect(countSalesOutsideSession("c1")).resolves.toBe(95);
    expect(prismaMock.bookshopSale.count).toHaveBeenCalledWith({ where: { churchId: "c1", sessionId: null } });
  });
});
