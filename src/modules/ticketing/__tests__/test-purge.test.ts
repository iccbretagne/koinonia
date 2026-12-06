/**
 * Tests — spec 099 : purge des réservations de test d'un événement de billetterie (Prisma mocké).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));

const { previewTestPurge, purgeTestBookings } = await import("../services/test-purge");

const event = (p: Record<string, unknown> = {}) => ({
  id: "ev-1",
  churchId: "c1",
  slug: "nuit-2026",
  title: "Nuit de la traversée",
  status: "OPEN",
  purgedAt: null,
  nextReference: 4,
  seatsAlertSent: true,
  capacityAlertLevel: 90,
  ...p,
});

const BOOKINGS = [
  { id: "b1", reference: "NDT-0001", contactName: "Jean Dupont", status: "ACTIVE", createdAt: new Date("2026-12-01"), _count: { participants: 2 } },
  { id: "b2", reference: "NDT-0002", contactName: "Awa Traoré", status: "CANCELLED", createdAt: new Date("2026-12-02"), _count: { participants: 1 } },
];

function seed({ ev = event(), bookings = BOOKINGS, empty = false } = {}) {
  prismaMock.ticketingEvent.findUnique.mockResolvedValue(ev);
  prismaMock.ticketingEvent.update.mockResolvedValue(ev);
  prismaMock.ticketingBooking.findMany.mockResolvedValue(empty ? [] : bookings);
  prismaMock.ticketingParticipant.count.mockResolvedValue(empty ? 0 : 3);
  prismaMock.ticketingItem.count.mockImplementation(async (a: { where: { deliveredQty?: unknown } }) => (empty ? 0 : a.where.deliveredQty ? 1 : 2));
  prismaMock.ticketingPayment.count.mockResolvedValue(empty ? 0 : 2);
  prismaMock.ticketingPayment.aggregate.mockResolvedValue({ _sum: { amount: empty ? null : 30 } });
  prismaMock.ticketingPayment.findMany.mockResolvedValue(empty ? [] : [{ id: "pay1", status: "CONFIRMED" }]);
  prismaMock.ticketingPassage.count.mockImplementation(async (a: { where: { subject?: string } }) => (empty ? 0 : a.where.subject ? 1 : 5));
  prismaMock.ticketingPassage.findFirst.mockResolvedValue(empty ? null : { receivedAt: new Date("2026-12-03") });
  prismaMock.ticketingOnsiteSale.count.mockResolvedValue(empty ? 0 : 1);
  prismaMock.ticketingOnsiteSale.aggregate.mockResolvedValue({ _sum: { amount: empty ? null : 8 } });
  prismaMock.ticketingOnsiteSale.findFirst.mockResolvedValue(empty ? null : { soldAt: new Date("2026-12-03") });
}

const status = (p: Promise<unknown>) => p.then(() => 200, (e: { statusCode?: number }) => e.statusCode);

describe("purge des réservations de test (spec 099)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    seed();
  });

  it("aperçu : chiffre tout, liste les réservations, donne le texte à recopier, ne modifie rien", async () => {
    const v = await previewTestPurge("ev-1");
    expect(v.purgeable).toBe(true);
    expect(v.counts).toEqual({
      bookings: 2, participants: 3, items: 2, deliveredItems: 1, payments: 2, confirmedAmount: 30,
      passages: 5, staffPassages: 1, onsiteSales: 1, onsiteAmount: 8,
    });
    expect(v.bookings.map((b) => b.reference)).toEqual(["NDT-0001", "NDT-0002"]);
    expect(v.confirmText).toBe("nuit-2026");
    expect(v.fingerprint).toMatch(/^[0-9a-f]{64}$/);
    expect(prismaMock.ticketingEvent.update).not.toHaveBeenCalled();
    expect(prismaMock.ticketingBooking.deleteMany).not.toHaveBeenCalled();
  });

  it("l'empreinte change dès qu'une donnée change", async () => {
    const a = (await previewTestPurge("ev-1")).fingerprint;
    prismaMock.ticketingPayment.findMany.mockResolvedValue([{ id: "pay1", status: "REJECTED" }]);
    expect((await previewTestPurge("ev-1")).fingerprint).not.toBe(a);
  });

  it("supprime tout dans une transaction, verrou d'abord, puis remet les compteurs et journalise sans nom", async () => {
    const { fingerprint } = await previewTestPurge("ev-1");
    const { counts } = await purgeTestBookings("ev-1", "org-1", { fingerprint, confirmText: "  NUIT-2026 " });
    expect(counts.bookings).toBe(2);
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
    const where = { eventId: "ev-1" };
    expect(prismaMock.ticketingOnsiteSale.deleteMany).toHaveBeenCalledWith({ where });
    expect(prismaMock.ticketingPassage.deleteMany).toHaveBeenCalledWith({ where });
    expect(prismaMock.ticketingPayment.deleteMany).toHaveBeenCalledWith({ where });
    expect(prismaMock.ticketingItem.deleteMany).toHaveBeenCalledWith({ where: { booking: where } });
    expect(prismaMock.ticketingParticipant.deleteMany).toHaveBeenCalledWith({ where });
    expect(prismaMock.ticketingBooking.deleteMany).toHaveBeenCalledWith({ where });
    const updates = prismaMock.ticketingEvent.update.mock.calls.map((c) => c[0].data);
    expect(updates[0]).toEqual({ updatedAt: expect.any(Date) });
    expect(updates[1]).toEqual({ nextReference: 1, seatsAlertSent: false, capacityAlertLevel: 0, testPurgedAt: expect.any(Date) });
    // Ni le paramétrage, ni l'équipe, ni le site ne sont touchés.
    for (const model of ["ticketingOption", "ticketingVariant", "ticketingTariff", "ticketingPost", "ticketingAssignment", "ticketingEventRole", "ticketingSite"] as const) {
      const m = (prismaMock as unknown as Record<string, { deleteMany?: { mock: { calls: unknown[] } } }>)[model];
      if (m?.deleteMany) expect(m.deleteMany.mock.calls, model).toHaveLength(0);
    }
    expect(logAudit).toHaveBeenCalledWith({ userId: "org-1", churchId: "c1", action: "DELETE", entityType: "TicketingEvent", entityId: "ev-1", details: { testPurge: counts } });
    expect(JSON.stringify(logAudit.mock.calls)).not.toMatch(/Jean|Awa|NDT-/);
  });

  it("refuse un texte de confirmation faux ou une empreinte périmée, sans rien supprimer", async () => {
    const { fingerprint } = await previewTestPurge("ev-1");
    expect(await status(purgeTestBookings("ev-1", "org-1", { fingerprint, confirmText: "nuit" }))).toBe(400);
    expect(await status(purgeTestBookings("ev-1", "org-1", { fingerprint: "0".repeat(64), confirmText: "nuit-2026" }))).toBe(409);
    expect(prismaMock.ticketingBooking.deleteMany).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("événement clôturé ou déjà anonymisé : non purgeable", async () => {
    seed({ ev: event({ status: "ARCHIVED" }) });
    const v = await previewTestPurge("ev-1");
    expect(v.purgeable).toBe(false);
    expect(v.reason).toContain("clôturé");
    expect(await status(purgeTestBookings("ev-1", "org-1", { fingerprint: v.fingerprint, confirmText: "nuit-2026" }))).toBe(409);
    seed({ ev: event({ purgedAt: new Date() }) });
    expect((await previewTestPurge("ev-1")).purgeable).toBe(false);
  });

  it("inscriptions fermées : purgeable ; rien à purger quand tout est vierge", async () => {
    seed({ ev: event({ status: "CLOSED" }) });
    expect((await previewTestPurge("ev-1")).purgeable).toBe(true);
    seed({ ev: event({ nextReference: 1, seatsAlertSent: false, capacityAlertLevel: 0 }), empty: true });
    const v = await previewTestPurge("ev-1");
    expect(v.purgeable).toBe(false);
    expect(v.reason).toContain("Rien à purger");
  });

  it("compteurs restés sales sans réservation : purgeable pour les remettre à zéro", async () => {
    seed({ empty: true });
    expect((await previewTestPurge("ev-1")).purgeable).toBe(true);
  });

  it("événement inconnu : 404", async () => {
    prismaMock.ticketingEvent.findUnique.mockResolvedValue(null);
    expect(await status(previewTestPurge("ev-x"))).toBe(404);
  });
});
