import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { createReceiptBatch, updateReceiptBatch } = await import("../services/stock");
const { receiptBatchInputSchema, receiptBatchUpdateSchema } = await import("../schemas");
const { fewLeftOf } = await import("../services/storefront");
const { bookTheme, receiptBatches } = await import("../services/elib/map");

const actor = { id: "u1", manage: false };
const batchRow = { id: "lot1", date: new Date("2026-11-05T00:00:00Z"), label: "Editheos Lyon", externalRef: null, externalUrl: null, note: null, createdAt: new Date(), origin: { id: "o1", name: "Editheos" }, createdBy: { name: "Uriel" }, receipts: [{ id: "r1", quantity: 3, unitCost: null, reversePct: 70, book: { id: "b1", title: "Livre", code: null } }] };
const input = (over: Record<string, unknown> = {}) =>
  receiptBatchInputSchema.parse({ originId: "o1", date: "2026-11-05", label: "Editheos Lyon", externalUrl: "https://metanoia.example/p/1", lines: [{ bookId: "b1", quantity: 3 }, { bookId: "b2", quantity: 2, unitCost: 4.5 }], ...over });

describe("lots de réception (spec 097, lot 8c)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.bookshopOrigin.findFirst.mockResolvedValue({ id: "o1", reversePct: 70, archivedAt: null } as never);
    prismaMock.bookshopBook.findFirst.mockResolvedValue({ id: "b1", title: "Livre", isPack: false } as never);
    prismaMock.bookshopReceiptBatch.create.mockResolvedValue({ id: "lot1" } as never);
    prismaMock.bookshopReceiptBatch.findUniqueOrThrow.mockResolvedValue(batchRow as never);
  });

  it("crée le lot et ses réceptions ensemble, origine et part due figées sur chaque réception", async () => {
    const view = await createReceiptBatch("c1", input(), actor);
    expect(prismaMock.$transaction).toHaveBeenCalled();
    const rows = (prismaMock.bookshopReceipt.createMany.mock.calls[0][0] as { data: Record<string, unknown>[] }).data;
    expect(rows).toHaveLength(2);
    expect(rows.every((r) => r.batchId === "lot1" && r.originId === "o1" && r.reversePct === 70 && r.churchId === "c1")).toBe(true);
    expect(rows[1]).toMatchObject({ bookId: "b2", quantity: 2, unitCost: 4.5 });
    expect(view).toMatchObject({ label: "Editheos Lyon", quantity: 3, date: "2026-11-05" });
  });

  it("refuse un pack, une origine archivée, un livre en double et un lien non https", async () => {
    prismaMock.bookshopBook.findFirst.mockResolvedValueOnce({ id: "p1", title: "Pack", isPack: true } as never);
    await expect(createReceiptBatch("c1", input(), actor)).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.bookshopOrigin.findFirst.mockResolvedValueOnce({ id: "o1", reversePct: 70, archivedAt: new Date() } as never);
    await expect(createReceiptBatch("c1", input(), actor)).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.bookshopReceiptBatch.create).not.toHaveBeenCalled();
    expect(receiptBatchInputSchema.safeParse({ originId: "o1", date: "2026-11-05", label: "L", lines: [{ bookId: "b1", quantity: 1 }, { bookId: "b1", quantity: 2 }] }).success).toBe(false);
    expect(receiptBatchUpdateSchema.safeParse({ label: "L", externalUrl: "http://metanoia.example" }).success).toBe(false);
  });

  it("se complète ensuite (nom, note, Metanoia) dans son église, sans toucher aux réceptions", async () => {
    prismaMock.bookshopReceiptBatch.findFirst.mockResolvedValueOnce(null);
    await expect(updateReceiptBatch("autre", "lot1", receiptBatchUpdateSchema.parse({ label: "X" }), actor)).rejects.toMatchObject({ statusCode: 404 });
    prismaMock.bookshopReceiptBatch.findFirst.mockResolvedValueOnce({ label: "Editheos", externalRef: null, externalUrl: null, note: null } as never);
    prismaMock.bookshopReceiptBatch.update.mockResolvedValueOnce(batchRow as never);
    await updateReceiptBatch("c1", "lot1", receiptBatchUpdateSchema.parse({ label: "Editheos Lyon", externalRef: "F-12", externalUrl: "" }), actor);
    expect(prismaMock.bookshopReceiptBatch.update.mock.calls[0][0]).toMatchObject({ where: { id: "lot1" }, data: { label: "Editheos Lyon", externalRef: "F-12", externalUrl: null, note: null } });
    expect(prismaMock.bookshopReceipt.updateMany).not.toHaveBeenCalled();
  });
});

describe("reprise d'eLib (lot 8c)", () => {
  it("vide « Standard » et « Pack », garde les thèmes", () => {
    expect(bookTheme("Standard")).toBeNull();
    expect(bookTheme(" pack ")).toBeNull();
    expect(bookTheme("")).toBeNull();
    expect(bookTheme("Prière")).toBe("Prière");
  });

  it("regroupe les réceptions de même jour, origine et note en lots", () => {
    const lots = [
      { id: 1, date: "2026-11-05 10:00:00", ownerId: 1, note: "Facture 12" },
      { id: 2, date: "2026-11-05 10:05:00", ownerId: 1, note: "Facture 12 " },
      { id: 3, date: "2026-11-05", ownerId: 2, note: null },
      { id: 4, date: "2026-11-06", ownerId: 1, note: "Facture 12" },
    ];
    const g = receiptBatches(lots, (id) => (id === 2 ? "Fonds propre" : "Editheos"));
    expect(g.map((x) => [x.label, x.lots.map((l) => l.id)])).toEqual([
      ["Facture 12", [1, 2]],
      ["Fonds propre — 05/11/2026", [3]],
      ["Facture 12", [4]],
    ]);
  });
});

describe("vitrine (lot 8c)", () => {
  it("« Plus que N » seulement sous le seuil de stock faible", () => {
    expect(fewLeftOf(2, 3)).toBe(2);
    expect(fewLeftOf(3, 3)).toBe(3);
    expect(fewLeftOf(4, 3)).toBeNull();
    expect(fewLeftOf(0, 3)).toBeNull();
    expect(fewLeftOf(1, 0)).toBeNull();
  });
});
