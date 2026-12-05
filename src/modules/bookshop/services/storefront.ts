/**
 * Vitrine publique de la librairie (spec 097, lot 5) : `/librairie/<église>`, sans connexion.
 * Coupée par défaut ; une église inconnue ou une vitrine coupée donnent la même réponse (`null`).
 * Le public ne voit jamais de quantité : « disponible » ou « sur commande ».
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import type { StorefrontSettingsInput } from "../schemas";
import { readCover } from "./catalog";
import { stockOverview } from "./stock";

export async function getBookshopSettings(churchId: string) {
  const row = await prisma.bookshopSettings.findUnique({ where: { churchId }, select: { storefrontEnabled: true, storefrontIntro: true, lowStockThreshold: true } });
  return { storefrontEnabled: row?.storefrontEnabled ?? false, storefrontIntro: row?.storefrontIntro ?? null, lowStockThreshold: row?.lowStockThreshold ?? 3 };
}

export async function saveBookshopSettings(churchId: string, input: StorefrontSettingsInput, userId: string) {
  await prisma.bookshopSettings.upsert({
    where: { churchId },
    create: { churchId, ...input, updatedById: userId },
    update: { ...input, updatedById: userId },
  });
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopSettings", entityId: churchId, details: { ...input } });
  return getBookshopSettings(churchId);
}

/**
 * Église dont la vitrine est active, ou `null` (même réponse pour toute raison). `preview` :
 * vitrine coupée ou en mode reprise lue quand même — réservé à l'aperçu d'un responsable, dont
 * le droit est vérifié par l'appelant.
 */
export async function storefrontChurch(slug: string, preview = false) {
  const church = await prisma.church.findUnique({ where: { slug }, select: { id: true, name: true, slug: true, bookshopSettings: { select: { storefrontEnabled: true, storefrontIntro: true, importStatus: true } } } });
  // Mode reprise (lot 2) : la vitrine n'existe pas encore pour le public.
  if (!church) return null;
  const s = church.bookshopSettings;
  if (!preview && (!s?.storefrontEnabled || s.importStatus === "IMPORTING")) return null;
  return { id: church.id, name: church.name, slug: church.slug, intro: s?.storefrontIntro ?? null };
}

/** Quantité montrée en vitrine : seulement quand 0 < stock ≤ seuil de stock faible, sinon nul. */
export function fewLeftOf(stock: number, minStock: number): number | null {
  return stock > 0 && stock <= minStock ? stock : null;
}

export async function publicStorefront(slug: string, preview = false) {
  const church = await storefrontChurch(slug, preview);
  if (!church) return null;
  const [books, stock] = await Promise.all([
    prisma.bookshopBook.findMany({
      where: { churchId: church.id, active: true },
      select: { id: true, code: true, title: true, subtitle: true, series: true, volume: true, author: true, publisher: true, category: true, description: true, price: true, isPack: true, coverKey: true },
      orderBy: [{ title: "asc" }, { volume: "asc" }],
    }),
    stockOverview(church.id),
  ]);
  const total = new Map(stock.map((s) => [s.bookId, s.total]));
  const min = new Map(stock.map((s) => [s.bookId, s.minStock]));
  return {
    church,
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      series: b.series,
      volume: b.volume,
      author: b.author,
      publisher: b.publisher,
      // Fiche du livre (lot 8a) : ISBN et résumé, publics comme dans eLib ; jamais de quantité.
      code: b.code,
      description: b.description,
      category: b.category,
      price: Number(b.price),
      isPack: b.isPack,
      hasCover: !!b.coverKey,
      available: (total.get(b.id) ?? 0) > 0,
      // Lot 8c : « Plus que N » sous le seuil de stock faible du livre, jamais la quantité au-dessus.
      fewLeft: fewLeftOf(total.get(b.id) ?? 0, min.get(b.id) ?? 0),
    })),
  };
}
export type BookshopStorefrontView = NonNullable<Awaited<ReturnType<typeof publicStorefront>>>;

/** Couverture servie au public : vitrine active et livre actif seulement. */
export async function publicCover(slug: string, bookId: string, preview = false): Promise<Buffer | null> {
  const church = await storefrontChurch(slug, preview);
  if (!church) return null;
  const book = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId: church.id, active: true }, select: { id: true } });
  return book ? readCover(church.id, bookId) : null;
}
