import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
const notifyUsers = vi.fn();
const notifyUsersWithRole = vi.fn();
vi.mock("@/lib/notifications", () => ({ notifyUsers: (...a: unknown[]) => notifyUsers(...a), notifyUsersWithRole: (...a: unknown[]) => notifyUsersWithRole(...a) }));
const createOrderSale = vi.fn();
const settleOrderSale = vi.fn();
vi.mock("../services/sales", () => ({ createOrderSale: (...a: unknown[]) => createOrderSale(...a), settleOrderSale: (...a: unknown[]) => settleOrderSale(...a) }));
vi.mock("../services/reservations", () => ({ bookshopTeamUserIds: vi.fn().mockResolvedValue(["team1"]) }));
vi.mock("../services/stock", () => ({ stockOverview: vi.fn().mockResolvedValue([{ bookId: "b1", total: 10 }, { bookId: "b2", total: 2 }]) }));

const orders = await import("../services/orders");
const shares = await import("../services/shares");
const { availabilityOf, bagLabel } = await import("../schemas");

const input = { supplierChurchId: "sup", note: null, bags: [{ fullName: "Marie Dupont", phone: "0600000000", lines: [{ bookId: "b1", quantity: 2 }] }] };

describe("commandes entre églises (spec 097, lot 7, ADR-0036)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.$transaction.mockImplementation(async (fn: unknown) => (typeof fn === "function" ? fn(prismaMock) : Promise.all(fn as Promise<unknown>[])));
  });

  it("disponibilité indicative et libellé « Prénom I. »", () => {
    expect([availabilityOf(0, 3), availabilityOf(3, 3), availabilityOf(4, 3)]).toEqual(["on_order", "low", "available"]);
    expect(bagLabel("  marie  de la Tour ")).toBe("marie T.");
    expect(bagLabel("Paul")).toBe("Paul");
  });

  it("catalogue partagé : sans partage actif, rien ; sinon jamais de quantité", async () => {
    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue(null);
    expect(await shares.sharedCatalog("sup", "cli")).toBeNull();
    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.church.findUnique.mockResolvedValue({ id: "sup", name: "Rennes" });
    prismaMock.bookshopBook.findMany.mockResolvedValue([
      { id: "b1", title: "A", subtitle: null, author: null, category: null, price: 10, isPack: false, coverKey: null, packItems: [] },
      { id: "b2", title: "B", subtitle: null, author: null, category: null, price: 5, isPack: false, coverKey: "k", packItems: [] },
    ]);
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ lowStockThreshold: 3 });
    const cat = await shares.sharedCatalog("sup", "cli");
    expect(cat!.books.map((b) => b.availability)).toEqual(["available", "low"]);
    expect(JSON.stringify(cat)).not.toMatch(/"total"|"stock"|origin/);
  });

  it("création : partage actif exigé ; libellé calculé, nom et téléphone gardés côté invité", async () => {
    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue(null);
    await expect(orders.createOrder("cli", input, "u1")).rejects.toMatchObject({ statusCode: 404 });

    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.bookshopBook.count.mockResolvedValue(1);
    prismaMock.bookshopOrder.create.mockResolvedValue({ id: "o1" });
    prismaMock.bookshopOrder.findFirst.mockResolvedValue(null);
    await orders.createOrder("cli", input, "u1").catch(() => undefined);
    expect(prismaMock.bookshopBook.count.mock.calls[0][0].where).toEqual({ id: { in: ["b1"] }, churchId: "sup", active: true });
    expect(prismaMock.bookshopOrderBag.create.mock.calls[0][0].data).toMatchObject({ orderId: "o1", fullName: "Marie Dupont", phone: "0600000000", label: "Marie D." });
  });

  it("côté fournisseur : ni nom complet ni téléphone lus, brouillons invisibles", async () => {
    prismaMock.bookshopOrder.findMany.mockResolvedValue([]);
    await orders.listIncomingOrders("sup");
    const arg = prismaMock.bookshopOrder.findMany.mock.calls[0][0];
    expect(arg.where).toEqual({ supplierChurchId: "sup", status: { not: "DRAFT" } });
    expect(arg.select.bags.select).toEqual({ id: true, position: true, label: true });
  });

  it("envoi : brouillon seulement, partage actif ; l'équipe du fournisseur est prévenue sans nom de fidèle", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce({ status: "DRAFT", supplierChurchId: "sup", client: { name: "Vannes" }, _count: { lines: 1 } });
    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue(null);
    await expect(orders.clientOrderAction("cli", "o1", "send", "u1")).rejects.toMatchObject({ statusCode: 409 });

    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce({ status: "DRAFT", supplierChurchId: "sup", client: { name: "Vannes" }, _count: { lines: 1 } });
    prismaMock.bookshopCatalogShare.findFirst.mockResolvedValue({ id: "s1" });
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 1 });
    await orders.clientOrderAction("cli", "o1", "send", "u1").catch(() => undefined);
    expect(prismaMock.bookshopOrder.updateMany.mock.calls[0][0].where).toEqual({ id: "o1", clientChurchId: "cli", status: "DRAFT" });
    expect(notifyUsers).toHaveBeenCalledWith(["team1"], expect.objectContaining({ domain: "bookshop", type: "BOOKSHOP_ORDER_SENT" }));
    expect(JSON.stringify(notifyUsers.mock.calls)).not.toContain("Marie");
  });

  it("annulation : impossible une fois prête", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValue({ status: "READY", supplierChurchId: "sup", client: { name: "Vannes" }, _count: { lines: 1 } });
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 0 });
    await expect(orders.clientOrderAction("cli", "o1", "cancel", "u1")).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.bookshopOrder.updateMany.mock.calls[0][0].where.status).toEqual({ in: ["DRAFT", "SENT", "RECEIVED", "PREPARING"] });
  });

  const supplyOrder = (over: Record<string, unknown> = {}) => ({
    status: "READY",
    clientChurchId: "cli",
    createdById: "u9",
    saleId: null,
    client: { name: "Vannes" },
    supplier: { name: "Rennes" },
    lines: [
      { id: "l1", bookId: "b1", quantity: 2, unavailable: 1 },
      { id: "l2", bookId: "b1", quantity: 1, unavailable: 0 },
      { id: "l3", bookId: "b2", quantity: 1, unavailable: 1 },
    ],
    ...over,
  });

  it("remise : une vente des exemplaires disponibles, l'église invitée en client ; commande passée « Remise » dans la transaction", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder());
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 1 });
    createOrderSale.mockImplementation(async (_c: string, _o: unknown, _u: string, inTx: (tx: unknown, id: string) => Promise<void>) => inTx(prismaMock, "sale1"));
    await orders.supplyOrderAction("sup", "o1", { action: "deliver" }, "u1").catch(() => undefined);
    const [church, order] = createOrderSale.mock.calls[0];
    expect(church).toBe("sup");
    expect(order).toMatchObject({ id: "o1", clientChurchId: "cli", lines: [{ bookId: "b1", quantity: 2 }] });
    expect(prismaMock.bookshopOrder.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: "o1", supplierChurchId: "sup", status: "READY" }, data: { status: "DELIVERED", saleId: "sale1" } });
  });

  it("remise : seulement une commande prête ; tout indisponible ⇒ 409", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ status: "PREPARING" }));
    await expect(orders.supplyOrderAction("sup", "o1", { action: "deliver" }, "u1")).rejects.toMatchObject({ statusCode: 409 });
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ lines: [{ id: "l1", bookId: "b1", quantity: 1, unavailable: 1 }] }));
    await expect(orders.supplyOrderAction("sup", "o1", { action: "deliver" }, "u1")).rejects.toMatchObject({ statusCode: 409 });
    expect(createOrderSale).not.toHaveBeenCalled();
  });

  it("indisponibles : pas plus que commandé ; règlement : une commande remise seulement", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ status: "PREPARING" }));
    await expect(orders.supplyOrderAction("sup", "o1", { action: "unavailable", lines: [{ lineId: "l2", unavailable: 2 }] }, "u1")).rejects.toMatchObject({ statusCode: 400 });
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ status: "READY" }));
    await expect(orders.supplyOrderAction("sup", "o1", { action: "settle", method: "CASH" }, "u1")).rejects.toMatchObject({ statusCode: 409 });

    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ status: "DELIVERED", saleId: "sale1" }));
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 1 });
    await orders.supplyOrderAction("sup", "o1", { action: "settle", method: "WERO" }, "u1").catch(() => undefined);
    expect(settleOrderSale).toHaveBeenCalledWith(prismaMock, "sale1", "WERO");
  });

  it("prête : l'auteur et l'équipe de l'église invitée sont prévenus des indisponibilités", async () => {
    prismaMock.bookshopOrder.findFirst.mockResolvedValueOnce(supplyOrder({ status: "PREPARING" }));
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 1 });
    await orders.supplyOrderAction("sup", "o1", { action: "ready" }, "u1").catch(() => undefined);
    expect(notifyUsers).toHaveBeenCalledWith(["u9", "team1"], expect.objectContaining({ type: "BOOKSHOP_ORDER_READY", title: "Commande prête, avec des indisponibilités" }));
  });

  it("anonymisation : commandes closes depuis 365 jours, deux côtés", async () => {
    prismaMock.bookshopOrderBag.updateMany.mockResolvedValue({ count: 3 });
    prismaMock.bookshopOrder.updateMany.mockResolvedValue({ count: 1 });
    const now = new Date("2026-12-02T00:00:00Z");
    expect(await orders.anonymizeOrders(now)).toEqual({ ordersAnonymized: 1, bagsAnonymized: 3 });
    const bagArgs = prismaMock.bookshopOrderBag.updateMany.mock.calls[0][0];
    expect(bagArgs.data).toEqual({ fullName: "Anonyme", phone: null, label: "Anonyme" });
    expect(bagArgs.where.order.closedAt.lt.getTime()).toBe(now.getTime() - 365 * 86_400_000);
  });
});
