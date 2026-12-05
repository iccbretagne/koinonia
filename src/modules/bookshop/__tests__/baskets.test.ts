import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { basketInputSchema } = await import("../schemas");
const { sendBasket, pendingBaskets, takeBasket, purgeBaskets, BASKET_OFFER_MS, BASKET_PURGE_MS } = await import("../services/baskets");
const { isValidBarcode, debouncer } = await import("@/lib/barcode-scanner");

const now = new Date("2026-12-02T10:00:00Z");

describe("paniers du téléphone (spec 097, lot 6)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("envoi : livres actifs de l'église seulement, avec le profil de l'acheteur noté", async () => {
    prismaMock.bookshopBook.count.mockResolvedValue(1);
    prismaMock.bookshopBasket.create.mockResolvedValue({ id: "k1" });
    const input = basketInputSchema.parse({ lines: [{ bookId: "b1", quantity: 2 }, { bookId: "b1", quantity: 1 }], buyerGender: "FEMALE", buyerAge: "ADULT", buyerStar: true });
    await sendBasket("c1", input, "u1");
    expect(prismaMock.bookshopBook.count.mock.calls[0][0].where).toEqual({ id: { in: ["b1"] }, churchId: "c1", active: true });
    expect(prismaMock.bookshopBasket.create.mock.calls[0][0].data).toMatchObject({ churchId: "c1", createdById: "u1", buyerGender: "FEMALE", buyerAge: "ADULT", buyerStar: true });

    prismaMock.bookshopBook.count.mockResolvedValue(0);
    await expect(sendBasket("c1", basketInputSchema.parse({ lines: [{ bookId: "zz", quantity: 1 }] }), "u1")).rejects.toMatchObject({ statusCode: 400 });
  });

  it("profil de l'acheteur facultatif (ancien téléphone sans ces champs) ; anciennes tranches d'âge refusées", () => {
    expect(basketInputSchema.parse({ lines: [{ bookId: "b1", quantity: 1 }] })).toMatchObject({ buyerGender: null, buyerAge: null, buyerStar: null });
    expect(basketInputSchema.safeParse({ lines: [{ bookId: "b1", quantity: 1 }], buyerAge: "AGE_18_25" }).success).toBe(false);
  });

  it("en attente : non pris, envoyés depuis moins de 24 h ; lignes illisibles ignorées", async () => {
    prismaMock.bookshopBasket.findMany.mockResolvedValue([
      { id: "k1", lines: [{ bookId: "b1", quantity: 2 }], buyerGender: "MALE", buyerAge: null, buyerStar: false, createdAt: now, createdBy: { name: "Paul" } },
      { id: "k2", lines: "abîmé", createdAt: now, createdBy: { name: null } },
    ]);
    const out = await pendingBaskets("c1", now);
    const where = prismaMock.bookshopBasket.findMany.mock.calls[0][0].where;
    expect(where).toMatchObject({ churchId: "c1", takenAt: null });
    expect(where.createdAt.gte.getTime()).toBe(now.getTime() - BASKET_OFFER_MS);
    expect(out).toMatchObject([
      { id: "k1", by: "Paul", count: 2, buyer: { gender: "MALE", age: null, star: false } },
      { id: "k2", by: "Équipe", count: 0, lines: [], buyer: { gender: null, age: null, star: null } },
    ]);
  });

  it("prise conditionnelle : une seule caisse ; déjà pris ou expiré ⇒ 409", async () => {
    prismaMock.bookshopBasket.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.bookshopBasket.findUnique.mockResolvedValue({ lines: [{ bookId: "b1", quantity: 3 }], buyerGender: null, buyerAge: "UNDER_18", buyerStar: null });
    expect(await takeBasket("c1", "k1", "u2", now)).toEqual({ lines: [{ bookId: "b1", quantity: 3 }], buyer: { gender: null, age: "UNDER_18", star: null } });
    const call = prismaMock.bookshopBasket.updateMany.mock.calls[0][0];
    expect(call.where).toMatchObject({ id: "k1", churchId: "c1", takenAt: null });
    expect(call.data).toEqual({ takenAt: now, takenById: "u2" });

    prismaMock.bookshopBasket.updateMany.mockResolvedValue({ count: 0 });
    await expect(takeBasket("c1", "k1", "u3", now)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("purge après 7 jours", async () => {
    prismaMock.bookshopBasket.deleteMany.mockResolvedValue({ count: 4 });
    expect(await purgeBaskets(now)).toEqual({ purged: 4 });
    expect(prismaMock.bookshopBasket.deleteMany.mock.calls[0][0].where.createdAt.lt.getTime()).toBe(now.getTime() - BASKET_PURGE_MS);
  });
});

describe("lecture des codes-barres", () => {
  it("clé EAN-13 / EAN-8 / UPC-A vérifiée ; autres codes acceptés", () => {
    expect(isValidBarcode("9782070612758")).toBe(true);
    expect(isValidBarcode("9782070612759")).toBe(false);
    expect(isValidBarcode("96385074")).toBe(true);
    expect(isValidBarcode("036000291452")).toBe(true);
    expect(isValidBarcode("ABC-123")).toBe(true);
    expect(isValidBarcode("12")).toBe(false);
  });

  it("anti-rebond : le même code n'est relu qu'après le délai", () => {
    const emit = debouncer(1000);
    expect(emit("A", 0)).toBe(true);
    expect(emit("A", 500)).toBe(false);
    expect(emit("B", 600)).toBe(true);
    expect(emit("B", 1700)).toBe(true);
  });
});
