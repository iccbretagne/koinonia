import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { stockOverview, declareAdjustment, reviewAdjustment, applyInventory, createReceipt } = await import("../services/stock");

const team = { id: "u-team", manage: false };
const lead = { id: "u-lead", manage: true };
const adjRow = (over: Record<string, unknown> = {}) => ({
  id: "adj-1",
  delta: -1,
  reason: "DAMAGE",
  note: null,
  status: "APPLIED",
  createdAt: new Date(),
  reviewedAt: null,
  reviewNote: null,
  book: { id: "b1", title: "Livre", code: null },
  origin: { id: "o1", name: "Fonds" },
  declaredBy: null,
  reviewedBy: null,
  ...over,
});

/** Réceptions et ajustements appliqués agrégés par livre et origine. */
function levels(receipts: [string, string, number][], adjustments: [string, string, number][] = []) {
  prismaMock.bookshopReceipt.groupBy.mockResolvedValue(receipts.map(([bookId, originId, q]) => ({ bookId, originId, _sum: { quantity: q } })) as never);
  prismaMock.bookshopAdjustment.groupBy.mockResolvedValue(adjustments.map(([bookId, originId, d]) => ({ bookId, originId, _sum: { delta: d } })) as never);
}

describe("stock de la librairie (spec 097, lot 1)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.bookshopBook.findFirst.mockResolvedValue({ id: "b1", title: "Livre", isPack: false } as never);
    prismaMock.bookshopOrigin.findFirst.mockResolvedValue({ id: "o1" } as never);
  });

  it("constate le stock : réceptions + ajustements appliqués, par origine, et le seuil de stock faible", async () => {
    prismaMock.bookshopBook.findMany.mockResolvedValue([
      { id: "b1", code: null, title: "A", author: null, minStock: 2, isPack: false, active: true, packItems: [] },
      { id: "b2", code: null, title: "B", author: null, minStock: 2, isPack: false, active: true, packItems: [] },
      { id: "p1", code: null, title: "Pack", author: null, minStock: 0, isPack: true, active: true, packItems: [{ bookId: "b1", quantity: 2 }, { bookId: "b2", quantity: 1 }] },
    ] as never);
    prismaMock.bookshopOrigin.findMany.mockResolvedValue([{ id: "o1", name: "Fonds" }, { id: "o2", name: "Dépôt" }] as never);
    levels([["b1", "o1", 5], ["b1", "o2", 4], ["b2", "o1", 2]], [["b1", "o1", -2]]);
    const rows = await stockOverview("c1");
    const by = Object.fromEntries(rows.map((r) => [r.bookId, r]));
    expect(by.b1.total).toBe(7);
    expect(by.b1.byOrigin).toEqual([{ originId: "o1", name: "Fonds", quantity: 3 }, { originId: "o2", name: "Dépôt", quantity: 4 }]);
    expect(by.b2.low).toBe(true);
    // Pack : min(floor(7 / 2), floor(2 / 1)) = 2
    expect(by.p1.total).toBe(2);
    // Seuls les ajustements appliqués comptent.
    expect(prismaMock.bookshopAdjustment.groupBy.mock.calls[0][0]).toMatchObject({ where: { status: "APPLIED" } });
  });

  it("un ajustement de l'équipe attend la relecture, sans contrôle de stock", async () => {
    prismaMock.bookshopAdjustment.create.mockResolvedValue(adjRow({ status: "PENDING" }) as never);
    await declareAdjustment("c1", { bookId: "b1", originId: "o1", delta: -50, reason: "LOSS", note: null }, team);
    expect(prismaMock.bookshopAdjustment.create.mock.calls[0][0].data).toMatchObject({ status: "PENDING", declaredById: "u-team" });
    expect(prismaMock.$queryRaw).not.toHaveBeenCalled();
  });

  it("un ajustement d'un responsable s'applique d'office, jamais sous zéro", async () => {
    levels([["b1", "o1", 3]]);
    await expect(declareAdjustment("c1", { bookId: "b1", originId: "o1", delta: -4, reason: "LOSS", note: null }, lead)).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.bookshopAdjustment.create).not.toHaveBeenCalled();
    prismaMock.bookshopAdjustment.create.mockResolvedValue(adjRow() as never);
    await declareAdjustment("c1", { bookId: "b1", originId: "o1", delta: -3, reason: "LOSS", note: null }, lead);
    expect(prismaMock.bookshopAdjustment.create.mock.calls[0][0].data).toMatchObject({ status: "APPLIED", reviewedById: "u-lead" });
  });

  it("un pack n'a pas de stock propre", async () => {
    prismaMock.bookshopBook.findFirst.mockResolvedValue({ id: "p1", title: "Pack", isPack: true } as never);
    await expect(createReceipt("c1", { bookId: "p1", originId: "o1", date: "2026-12-01", quantity: 1, unitCost: null, note: null }, lead)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("la réception fige la part de l'origine et refuse une origine archivée", async () => {
    prismaMock.bookshopOrigin.findFirst.mockResolvedValue({ id: "o1", reversePct: 30, archivedAt: null } as never);
    prismaMock.bookshopReceipt.create.mockResolvedValue({
      id: "r1", date: new Date("2026-12-01"), quantity: 3, unitCost: null, reversePct: 30, note: null, createdAt: new Date(), book: { id: "b1", title: "Livre", code: null }, origin: { id: "o1", name: "Fonds" }, createdBy: null,
    } as never);
    await createReceipt("c1", { bookId: "b1", originId: "o1", date: "2026-12-01", quantity: 3, unitCost: null, note: null }, team);
    expect(prismaMock.bookshopReceipt.create.mock.calls[0][0].data).toMatchObject({ reversePct: 30, createdById: "u-team" });
    prismaMock.bookshopOrigin.findFirst.mockResolvedValue({ id: "o1", reversePct: 30, archivedAt: new Date() } as never);
    await expect(createReceipt("c1", { bookId: "b1", originId: "o1", date: "2026-12-01", quantity: 3, unitCost: null, note: null }, team)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("relecture : réservée aux responsables, une seule fois", async () => {
    await expect(reviewAdjustment("c1", "adj-1", { decision: "apply", note: null }, team)).rejects.toMatchObject({ statusCode: 403 });
    prismaMock.bookshopAdjustment.findFirst.mockResolvedValue({ status: "APPLIED", bookId: "b1", originId: "o1", delta: -1 } as never);
    await expect(reviewAdjustment("c1", "adj-1", { decision: "reject", note: null }, lead)).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.bookshopAdjustment.findFirst.mockResolvedValue({ status: "PENDING", bookId: "b1", originId: "o1", delta: -5 } as never);
    levels([["b1", "o1", 2]]);
    await expect(reviewAdjustment("c1", "adj-1", { decision: "apply", note: null }, lead)).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.bookshopAdjustment.updateMany.mockResolvedValue({ count: 1 } as never);
    prismaMock.bookshopAdjustment.findUniqueOrThrow.mockResolvedValue(adjRow({ status: "REJECTED" }) as never);
    await reviewAdjustment("c1", "adj-1", { decision: "reject", note: "doublon" }, lead);
    expect(prismaMock.bookshopAdjustment.updateMany.mock.calls[0][0]).toMatchObject({ where: { status: "PENDING" }, data: { status: "REJECTED", reviewNote: "doublon" } });
  });

  it("inventaire : un ajustement par écart, au statut de l'acteur", async () => {
    prismaMock.bookshopBook.findMany.mockResolvedValue([{ id: "b1" }, { id: "b2" }] as never);
    prismaMock.bookshopOrigin.findMany.mockResolvedValue([{ id: "o1" }] as never);
    levels([["b1", "o1", 5], ["b2", "o1", 2]]);
    const res = await applyInventory("c1", { counts: [{ bookId: "b1", originId: "o1", counted: 4 }, { bookId: "b2", originId: "o1", counted: 2 }], note: null }, team);
    expect(res).toEqual({ adjustments: 1, status: "PENDING" });
    expect(prismaMock.bookshopAdjustment.createMany.mock.calls[0][0].data).toEqual([expect.objectContaining({ bookId: "b1", delta: -1, reason: "INVENTORY", status: "PENDING" })]);
    await expect(applyInventory("c1", { counts: [{ bookId: "b1", originId: "o1", counted: 1 }, { bookId: "b1", originId: "o1", counted: 2 }], note: null }, team)).rejects.toMatchObject({ statusCode: 400 });
  });
});
