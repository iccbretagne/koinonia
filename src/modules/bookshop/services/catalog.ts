/**
 * Catalogue de la librairie (spec 097, lot 1) : livres, packs, couvertures.
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { deleteFile, readStoredFile, storeFile } from "@/lib/file-storage";
import { processImage } from "@/lib/site-engine/images";
import { safeFetchImage } from "@/lib/safe-fetch";
import type { BookInput, BookUpdate, PackInput } from "../schemas";

const bookSelect = {
  id: true,
  code: true,
  title: true,
  subtitle: true,
  author: true,
  publisher: true,
  category: true,
  description: true,
  price: true,
  minStock: true,
  isPack: true,
  active: true,
  coverKey: true,
  updatedAt: true,
  packItems: { select: { bookId: true, quantity: true, book: { select: { title: true } } } },
} as const;

type BookRow = {
  id: string;
  code: string | null;
  title: string;
  subtitle: string | null;
  author: string | null;
  publisher: string | null;
  category: string | null;
  description: string | null;
  price: unknown;
  minStock: number;
  isPack: boolean;
  active: boolean;
  coverKey: string | null;
  updatedAt: Date;
  packItems: { bookId: string; quantity: number; book: { title: string } }[];
};

export function serializeBook(b: BookRow) {
  return {
    id: b.id,
    code: b.code,
    title: b.title,
    subtitle: b.subtitle,
    author: b.author,
    publisher: b.publisher,
    category: b.category,
    description: b.description,
    price: Number(b.price),
    minStock: b.minStock,
    isPack: b.isPack,
    active: b.active,
    hasCover: !!b.coverKey,
    updatedAt: b.updatedAt.toISOString(),
    packItems: b.packItems.map((i) => ({ bookId: i.bookId, quantity: i.quantity, title: i.book.title })),
  };
}
export type BookshopBookView = ReturnType<typeof serializeBook>;

/** Église d'un livre (l'église qui fait foi pour une route qui le vise), ou null. */
export async function bookChurchId(bookId: string): Promise<string | null> {
  const book = await prisma.bookshopBook.findUnique({ where: { id: bookId }, select: { churchId: true } });
  return book?.churchId ?? null;
}

export async function listBooks(churchId: string, filters: { q?: string; active?: boolean; category?: string } = {}) {
  const q = filters.q?.trim();
  const rows = await prisma.bookshopBook.findMany({
    where: {
      churchId,
      ...(filters.active === undefined ? {} : { active: filters.active }),
      ...(filters.category ? { category: filters.category } : {}),
      ...(q
        ? {
            OR: [
              { title: { contains: q } },
              { author: { contains: q } },
              { publisher: { contains: q } },
              { code: { contains: q.replace(/[\s-]/g, "").toUpperCase() } },
            ],
          }
        : {}),
    },
    select: bookSelect,
    orderBy: [{ title: "asc" }],
    take: 2000,
  });
  return rows.map(serializeBook);
}

export async function getBook(churchId: string, bookId: string) {
  const row = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId }, select: bookSelect });
  if (!row) throw new ApiError(404, "Livre introuvable");
  return serializeBook(row);
}

/** Valeurs déjà saisies, proposées en suggestions (catégories, éditeurs). */
export async function catalogSuggestions(churchId: string) {
  const [categories, publishers] = await Promise.all([
    prisma.bookshopBook.findMany({ where: { churchId, category: { not: null } }, distinct: ["category"], select: { category: true }, orderBy: { category: "asc" } }),
    prisma.bookshopBook.findMany({ where: { churchId, publisher: { not: null } }, distinct: ["publisher"], select: { publisher: true }, orderBy: { publisher: "asc" } }),
  ]);
  return { categories: categories.map((c) => c.category!), publishers: publishers.map((p) => p.publisher!) };
}

async function assertCodeFree(churchId: string, code: string | null | undefined, exceptId?: string) {
  if (!code) return;
  const other = await prisma.bookshopBook.findFirst({ where: { churchId, code, ...(exceptId ? { id: { not: exceptId } } : {}) }, select: { title: true } });
  if (other) throw new ApiError(409, `Ce code est déjà celui de « ${other.title} »`);
}

export async function createBook(churchId: string, input: BookInput, userId: string) {
  await assertCodeFree(churchId, input.code);
  const row = await prisma.bookshopBook.create({ data: { churchId, ...input }, select: bookSelect });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "BookshopBook", entityId: row.id, details: { after: input } });
  return serializeBook(row);
}

export async function updateBook(churchId: string, bookId: string, input: BookUpdate, userId: string) {
  const before = await getBook(churchId, bookId);
  await assertCodeFree(churchId, input.code, bookId);
  if (input.isPack === false && before.packItems.length > 0) throw new ApiError(409, "Videz d'abord la composition du pack");
  if (input.isPack === true && !before.isPack) {
    const used = await prisma.bookshopPackItem.count({ where: { bookId } });
    if (used > 0) throw new ApiError(409, "Ce livre fait partie d'un pack : il ne peut pas devenir un pack");
  }
  const row = await prisma.bookshopBook.update({ where: { id: bookId }, data: input, select: bookSelect });
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopBook", entityId: bookId, details: { before, after: input } });
  return serializeBook(row);
}

/** Composition d'un pack : des livres de la même église, qui ne sont pas eux-mêmes des packs. */
export async function setPackItems(churchId: string, packId: string, input: PackInput, userId: string) {
  const pack = await getBook(churchId, packId);
  if (!pack.isPack) throw new ApiError(409, "Ce livre n'est pas un pack");
  const ids = input.items.map((i) => i.bookId);
  if (ids.includes(packId)) throw new ApiError(400, "Un pack ne peut pas se contenir");
  const books = await prisma.bookshopBook.findMany({ where: { id: { in: ids }, churchId }, select: { id: true, isPack: true } });
  if (books.length !== ids.length) throw new ApiError(400, "Livre introuvable dans le catalogue");
  if (books.some((b) => b.isPack)) throw new ApiError(400, "Un pack ne peut pas contenir un autre pack");
  await prisma.$transaction([
    prisma.bookshopPackItem.deleteMany({ where: { packId } }),
    prisma.bookshopPackItem.createMany({ data: input.items.map((i) => ({ packId, bookId: i.bookId, quantity: i.quantity })) }),
  ]);
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopBook", entityId: packId, details: { before: { packItems: pack.packItems }, after: { packItems: input.items } } });
  return getBook(churchId, packId);
}

// ─── Couverture ───────────────────────────────────────────────────────────────

/** Réencode en WebP (≤ 640 px, sans métadonnées) et remplace la couverture. */
export async function setCover(churchId: string, bookId: string, buffer: Buffer, userId: string) {
  const book = await getBook(churchId, bookId);
  const processed = await processImage(buffer);
  const key = `bookshop/${churchId}/covers/${bookId}-${Date.now()}.webp`;
  await storeFile(key, processed.variants[0].data, "image/webp");
  const previous = await prisma.bookshopBook.findUnique({ where: { id: bookId }, select: { coverKey: true } });
  await prisma.bookshopBook.update({ where: { id: bookId }, data: { coverKey: key } });
  if (previous?.coverKey) await deleteFile(previous.coverKey).catch(() => undefined);
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopBook", entityId: bookId, details: { cover: book.hasCover ? "replaced" : "added" } });
}

/** Couverture téléchargée depuis une suggestion : même garde SSRF que les images de site. */
export async function setCoverFromUrl(churchId: string, bookId: string, url: string, userId: string) {
  await getBook(churchId, bookId);
  const buffer = await safeFetchImage(url);
  await setCover(churchId, bookId, buffer, userId);
}

export async function deleteCover(churchId: string, bookId: string, userId: string) {
  const row = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId }, select: { coverKey: true } });
  if (!row) throw new ApiError(404, "Livre introuvable");
  if (!row.coverKey) return;
  await prisma.bookshopBook.update({ where: { id: bookId }, data: { coverKey: null } });
  await deleteFile(row.coverKey).catch(() => undefined);
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopBook", entityId: bookId, details: { cover: "removed" } });
}

export async function readCover(churchId: string, bookId: string): Promise<Buffer | null> {
  const row = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId }, select: { coverKey: true } });
  return row?.coverKey ? readStoredFile(row.coverKey) : null;
}
