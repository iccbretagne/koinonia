import { describe, it, expect, beforeEach, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import type { BookshopAccess } from "../auth";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { bookshopHomeSummary, isBookshopHomeEmpty } = await import("../services/home");

const access = (a: Partial<BookshopAccess>): BookshopAccess => ({
  view: false, sell: false, manage: false, treasury: false, order: false, team: false, lead: false, ...a,
});

describe("carte Librairie de l'Accueil (spec 097, lot 8d)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.bookshopSettings.findUnique.mockResolvedValue(null);
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue({ openedAt: new Date("2026-12-06T08:40:00Z") });
    prismaMock.bookshopReservation.count.mockResolvedValue(2);
    prismaMock.bookshopOrder.count.mockResolvedValue(1);
    prismaMock.bookshopAdjustment.count.mockResolvedValue(3);
    prismaMock.bookshopCashSession.count.mockResolvedValue(1);
  });

  it("un bénévole de l'équipe : caisse et réservations, jamais les comptes des responsables", async () => {
    const s = await bookshopHomeSummary("c1", access({ view: true, sell: true, order: true, team: true }));
    expect(s).toMatchObject({ cashier: true, openSession: { openedAt: "2026-12-06T08:40:00.000Z" }, reservations: 2, orders: 0, adjustments: 0, sessionsToValidate: 0, writable: true });
    expect(prismaMock.bookshopAdjustment.count).not.toHaveBeenCalled();
    expect(prismaMock.bookshopOrder.count).not.toHaveBeenCalled();
    expect(prismaMock.bookshopReservation.count).toHaveBeenCalledWith({ where: { churchId: "c1", status: "PENDING" } });
  });

  it("un responsable : commandes du fournisseur, ajustements et journées à valider", async () => {
    const s = await bookshopHomeSummary("c1", access({ view: true, sell: true, manage: true, treasury: true, order: true, team: true, lead: true }));
    expect(s).toMatchObject({ orders: 1, adjustments: 3, sessionsToValidate: 1 });
    expect(prismaMock.bookshopOrder.count).toHaveBeenCalledWith({ where: { supplierChurchId: "c1", status: { in: ["SENT", "RECEIVED", "PREPARING"] } } });
  });

  it("consultation seule : rien à lire, pas de carte", async () => {
    const s = await bookshopHomeSummary("c1", access({ view: true }));
    expect(prismaMock.bookshopCashSession.findFirst).not.toHaveBeenCalled();
    expect(prismaMock.bookshopReservation.count).not.toHaveBeenCalled();
    expect(isBookshopHomeEmpty(s)).toBe(true);
  });

  it("un Admin hors équipe ne voit la caisse que lorsqu'elle est ouverte", async () => {
    prismaMock.bookshopReservation.count.mockResolvedValue(0);
    prismaMock.bookshopOrder.count.mockResolvedValue(0);
    prismaMock.bookshopAdjustment.count.mockResolvedValue(0);
    prismaMock.bookshopCashSession.count.mockResolvedValue(0);
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue(null);
    const admin = access({ view: true, sell: true, manage: true, treasury: true, order: true });
    const closed = await bookshopHomeSummary("c1", admin);
    expect(closed.cashier).toBe(false);
    expect(isBookshopHomeEmpty(closed)).toBe(true);
    prismaMock.bookshopCashSession.findFirst.mockResolvedValue({ openedAt: new Date() });
    expect(isBookshopHomeEmpty(await bookshopHomeSummary("c1", admin))).toBe(false);
  });

  it("mode reprise : aucun geste d'écriture", async () => {
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ importStatus: "IMPORTING", importedAt: null, importReport: null });
    const s = await bookshopHomeSummary("c1", access({ sell: true, team: true }));
    expect(s.writable).toBe(false);
  });
});
