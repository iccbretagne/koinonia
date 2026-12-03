import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));
const sendEmail = vi.fn();
vi.mock("@/lib/email", () => ({ sendEmail: (...a: unknown[]) => sendEmail(...a) }));
const notifyUsers = vi.fn();
const notifyUsersWithRole = vi.fn();
vi.mock("@/lib/notifications", () => ({ notifyUsers: (...a: unknown[]) => notifyUsers(...a), notifyUsersWithRole: (...a: unknown[]) => notifyUsersWithRole(...a) }));

const stockOverview = vi.fn();
vi.mock("../services/stock", () => ({ stockOverview: (...a: unknown[]) => stockOverview(...a) }));

const { createReservation, updateReservation, anonymizeReservations, ANONYMIZED_NAME } = await import("../services/reservations");
const { publicStorefront, publicCover, storefrontChurch } = await import("../services/storefront");

const input = { customerName: "Marie Dupont", email: "marie@example.org", phone: null, note: null, lines: [{ bookId: "b1", quantity: 2 }] };

describe("réservations de la librairie (spec 097, lot 5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.bookshopBook.count.mockResolvedValue(1);
    prismaMock.bookshopReservation.create.mockResolvedValue({ id: "r1" });
    prismaMock.department.findMany.mockResolvedValue([{ id: "d-lib" }]);
    prismaMock.userDepartment.findMany.mockResolvedValue([{ userChurchRole: { userId: "u-head" } }]);
    prismaMock.memberUserLink.findMany.mockResolvedValue([{ userId: "u-star" }, { userId: "u-head" }]);
  });

  it("vitrine : l'équipe est prévenue sans le nom du client, aucun journal sans compte", async () => {
    await createReservation("c1", input, { source: "ONLINE", userId: null, consentAt: new Date() });
    expect(notifyUsers).toHaveBeenCalledTimes(1);
    const [users, n] = notifyUsers.mock.calls[0];
    expect(users.sort()).toEqual(["u-head", "u-star"]);
    expect(n.domain).toBe("bookshop");
    expect(JSON.stringify(n)).not.toContain("Marie");
    expect(n.message).toContain("2 livres");
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("vitrine sans équipe : les Admins sont prévenus ; comptoir : journal sans nom, aucune notification", async () => {
    prismaMock.department.findMany.mockResolvedValue([]);
    await createReservation("c1", input, { source: "ONLINE", userId: null });
    expect(notifyUsersWithRole).toHaveBeenCalledWith("c1", "ADMIN", expect.objectContaining({ domain: "bookshop" }));
    vi.clearAllMocks();
    prismaMock.bookshopBook.count.mockResolvedValue(1);
    prismaMock.bookshopReservation.create.mockResolvedValue({ id: "r2" });
    await createReservation("c1", input, { source: "COUNTER", userId: "u1" });
    expect(notifyUsers).not.toHaveBeenCalled();
    expect(JSON.stringify(logAudit.mock.calls[0][0])).not.toContain("Marie");
  });

  it("livre inconnu ou retiré : 400", async () => {
    prismaMock.bookshopBook.count.mockResolvedValue(0);
    await expect(createReservation("c1", input, { source: "COUNTER", userId: "u1" })).rejects.toMatchObject({ statusCode: 400 });
  });

  it("disponible : prise conditionnelle, email au client ; close ⇒ 409", async () => {
    prismaMock.bookshopReservation.findFirst
      .mockResolvedValueOnce({ status: "PENDING" })
      .mockResolvedValueOnce({ email: "marie@example.org", customerName: "Marie <b>", church: { name: "ICC" }, lines: [{ quantity: 1, book: { title: "Livre" } }] })
      .mockResolvedValueOnce({ id: "r1", source: "ONLINE", status: "READY", customerName: "Marie", email: null, phone: null, note: null, consentAt: null, readyAt: new Date(), closedAt: null, saleId: null, anonymizedAt: null, createdAt: new Date(), createdBy: null, lines: [] });
    prismaMock.bookshopReservation.updateMany.mockResolvedValue({ count: 1 });
    stockOverview.mockResolvedValue([]);
    await updateReservation("c1", "r1", { status: "READY" }, "u1");
    expect(prismaMock.bookshopReservation.updateMany.mock.calls[0][0].where).toMatchObject({ id: "r1", churchId: "c1", status: { in: ["PENDING", "READY"] } });
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail.mock.calls[0][0].html).toContain("Marie &lt;b&gt;");

    prismaMock.bookshopReservation.findFirst.mockResolvedValueOnce({ status: "SERVED" });
    await expect(updateReservation("c1", "r1", { status: "CANCELLED" }, "u1")).rejects.toMatchObject({ statusCode: 409 });
  });

  it("anonymisation : closes depuis plus de 365 jours, nom remplacé, coordonnées et note effacées", async () => {
    prismaMock.bookshopReservation.updateMany.mockResolvedValue({ count: 3 });
    const now = new Date("2026-12-02T03:00:00Z");
    expect(await anonymizeReservations(now)).toEqual({ anonymized: 3 });
    const { where, data } = prismaMock.bookshopReservation.updateMany.mock.calls[0][0];
    expect(where).toEqual({ closedAt: { lt: new Date("2025-12-02T03:00:00Z") }, anonymizedAt: null });
    expect(data).toEqual({ customerName: ANONYMIZED_NAME, email: null, phone: null, note: null, anonymizedAt: now });
  });
});

describe("vitrine publique (spec 097, lot 5)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("vitrine coupée ou église inconnue : null, aucune donnée lue ; couverture non servie", async () => {
    prismaMock.church.findUnique.mockResolvedValue({ id: "c1", name: "ICC", slug: "rennes", bookshopSettings: { storefrontEnabled: false, storefrontIntro: null } });
    expect(await publicStorefront("rennes")).toBeNull();
    expect(await publicCover("rennes", "b1")).toBeNull();
    expect(prismaMock.bookshopBook.findMany).not.toHaveBeenCalled();
    prismaMock.church.findUnique.mockResolvedValue(null);
    expect(await publicStorefront("inconnue")).toBeNull();
  });

  it("mode reprise : vitrine fermée au public, lisible en aperçu (droit vérifié par l'appelant)", async () => {
    prismaMock.church.findUnique.mockResolvedValue({ id: "c1", name: "ICC", slug: "rennes", bookshopSettings: { storefrontEnabled: true, storefrontIntro: null, importStatus: "IMPORTING" } });
    expect(await storefrontChurch("rennes")).toBeNull();
    expect(await storefrontChurch("rennes", true)).toMatchObject({ id: "c1" });
    prismaMock.church.findUnique.mockResolvedValue(null);
    expect(await storefrontChurch("inconnue", true)).toBeNull();
  });

  it("vitrine active : livres actifs, disponible ou sur commande, jamais de quantité", async () => {
    prismaMock.church.findUnique.mockResolvedValue({ id: "c1", name: "ICC", slug: "rennes", bookshopSettings: { storefrontEnabled: true, storefrontIntro: "Retrait le dimanche" } });
    prismaMock.bookshopBook.findMany.mockResolvedValueOnce([
        { id: "b1", code: "9782000000001", title: "A", subtitle: null, author: null, publisher: "Éd.", category: null, description: "Résumé", price: 10, isPack: false, coverKey: "k" },
        { id: "b2", title: "B", subtitle: null, author: null, category: null, price: 12, isPack: false, coverKey: null },
      ]);
    stockOverview.mockResolvedValue([{ bookId: "b2", total: 3 }]);
    const store = await publicStorefront("rennes");
    expect(prismaMock.bookshopBook.findMany.mock.calls[0][0].where).toEqual({ churchId: "c1", active: true });
    expect(store?.church.intro).toBe("Retrait le dimanche");
    expect(store?.books.map((b) => [b.id, b.available, b.hasCover])).toEqual([
      ["b1", false, true],
      ["b2", true, false],
    ]);
    expect(Object.keys(store!.books[0])).not.toContain("stock");
    expect(Object.keys(store!.books[0])).not.toContain("total");
    // Fiche du livre (lot 8a) : résumé, éditeur et ISBN.
    expect(store!.books[0]).toMatchObject({ code: "9782000000001", publisher: "Éd.", description: "Résumé" });
  });
});
