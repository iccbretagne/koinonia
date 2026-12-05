/**
 * Paniers envoyés du téléphone à la caisse (spec 097, lot 6). Enregistrés en base : ils survivent
 * à un redémarrage. La caisse les interroge, en prend un par prise conditionnelle (une seule
 * caisse le charge). Non pris : plus proposé après 24 h, supprimé après 7 jours.
 */
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";
import { basketLinesSchema, type BasketInput } from "../schemas";

export const BASKET_OFFER_MS = 24 * 3_600_000;
export const BASKET_PURGE_MS = 7 * 86_400_000;

export async function basketChurchId(id: string): Promise<string | null> {
  const b = await prisma.bookshopBasket.findUnique({ where: { id }, select: { churchId: true } });
  return b?.churchId ?? null;
}

export async function sendBasket(churchId: string, input: BasketInput, userId: string) {
  const ids = [...new Set(input.lines.map((l) => l.bookId))];
  const found = await prisma.bookshopBook.count({ where: { id: { in: ids }, churchId, active: true } });
  if (found !== ids.length) throw new ApiError(400, "Livre introuvable dans le catalogue");
  return prisma.bookshopBasket.create({
    data: { churchId, createdById: userId, lines: input.lines, buyerGender: input.buyerGender, buyerAge: input.buyerAge, buyerStar: input.buyerStar },
    select: { id: true },
  });
}

/** Paniers en attente de l'église (24 dernières heures), les plus anciens d'abord. */
export async function pendingBaskets(churchId: string, now = new Date()) {
  const rows = await prisma.bookshopBasket.findMany({
    where: { churchId, takenAt: null, createdAt: { gte: new Date(now.getTime() - BASKET_OFFER_MS) } },
    select: { id: true, lines: true, buyerGender: true, buyerAge: true, buyerStar: true, createdAt: true, createdBy: { select: { name: true } } },
    orderBy: { createdAt: "asc" },
    take: 20,
  });
  return rows.map((r) => {
    const lines = basketLinesSchema.safeParse(r.lines);
    const items = lines.success ? lines.data : [];
    return {
      id: r.id,
      createdAt: r.createdAt.toISOString(),
      by: r.createdBy.name ?? "Équipe",
      lines: items,
      count: items.reduce((a, l) => a + l.quantity, 0),
      buyer: { gender: r.buyerGender ?? null, age: r.buyerAge ?? null, star: r.buyerStar ?? null },
    };
  });
}
export type BookshopBasketView = Awaited<ReturnType<typeof pendingBaskets>>[number];

/** Prend un panier (une seule fois) et rend ses lignes et le profil noté. Déjà pris ou expiré : 409. */
export async function takeBasket(churchId: string, id: string, userId: string, now = new Date()) {
  const res = await prisma.bookshopBasket.updateMany({
    where: { id, churchId, takenAt: null, createdAt: { gte: new Date(now.getTime() - BASKET_OFFER_MS) } },
    data: { takenAt: now, takenById: userId },
  });
  if (res.count !== 1) throw new ApiError(409, "Panier déjà pris ou expiré");
  const row = await prisma.bookshopBasket.findUnique({ where: { id }, select: { lines: true, buyerGender: true, buyerAge: true, buyerStar: true } });
  return {
    lines: basketLinesSchema.parse(row?.lines ?? []),
    buyer: { gender: row?.buyerGender ?? null, age: row?.buyerAge ?? null, star: row?.buyerStar ?? null },
  };
}

export async function purgeBaskets(now = new Date()) {
  const res = await prisma.bookshopBasket.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - BASKET_PURGE_MS) } } });
  return { purged: res.count };
}
