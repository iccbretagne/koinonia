/**
 * Partage du catalogue entre églises (spec 097, lot 7, ADR-0036) : un octroi dirigé fournisseur
 * → invitée, donné et retiré par le fournisseur, journalisé. Il ouvre la lecture du catalogue
 * actif avec une disponibilité **indicative** (seuil unique du fournisseur) et la commande —
 * jamais le stock exact, les origines, les ventes ni la trésorerie. Ces lectures se font sous la
 * garde de l'église **invitée** : aucun droit n'est évalué dans l'église fournisseur.
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { notifyUsersWithRole } from "@/lib/notifications";
import { paths } from "@/lib/paths";
import { availabilityOf, bookFullTitle } from "../schemas";
import { readCover } from "./catalog";
import { stockOverview } from "./stock";

export async function shareSupplierId(id: string): Promise<string | null> {
  const s = await prisma.bookshopCatalogShare.findUnique({ where: { id }, select: { supplierChurchId: true } });
  return s?.supplierChurchId ?? null;
}

/** Partages donnés par la librairie de `supplierChurchId`, et églises à qui le donner. */
export async function listShares(supplierChurchId: string) {
  const [shares, churches] = await Promise.all([
    prisma.bookshopCatalogShare.findMany({
      where: { supplierChurchId },
      select: { id: true, createdAt: true, revokedAt: true, client: { select: { id: true, name: true } }, createdBy: { select: { name: true } } },
      orderBy: { client: { name: "asc" } },
    }),
    prisma.church.findMany({ where: { id: { not: supplierChurchId } }, select: { id: true, name: true }, orderBy: { name: "asc" } }),
  ]);
  return {
    shares: shares.map((s) => ({ id: s.id, client: s.client, createdAt: s.createdAt.toISOString(), revokedAt: s.revokedAt?.toISOString() ?? null, createdBy: s.createdBy?.name ?? null })),
    churches,
  };
}
export type BookshopSharesView = Awaited<ReturnType<typeof listShares>>;

export async function giveShare(supplierChurchId: string, clientChurchId: string, userId: string) {
  if (clientChurchId === supplierChurchId) throw new ApiError(400, "Une église ne se partage pas son propre catalogue");
  const [client, supplier] = await Promise.all([
    prisma.church.findUnique({ where: { id: clientChurchId }, select: { id: true } }),
    prisma.church.findUnique({ where: { id: supplierChurchId }, select: { name: true } }),
  ]);
  if (!client) throw new ApiError(400, "Église introuvable");
  const row = await prisma.bookshopCatalogShare.upsert({
    where: { supplierChurchId_clientChurchId: { supplierChurchId, clientChurchId } },
    create: { supplierChurchId, clientChurchId, createdById: userId },
    update: { revokedAt: null, revokedById: null, createdById: userId, createdAt: new Date() },
    select: { id: true },
  });
  await logAudit({ userId, churchId: supplierChurchId, action: "CREATE", entityType: "BookshopCatalogShare", entityId: row.id, details: { clientChurchId } });
  await notifyUsersWithRole(clientChurchId, "ADMIN", {
    domain: "bookshop",
    type: "BOOKSHOP_SHARE_GIVEN",
    title: "Catalogue de librairie partagé",
    message: `La librairie de ${supplier?.name ?? "une autre église"} vous ouvre son catalogue : vous pouvez lui commander des livres.`,
    link: paths.bookshop.commandes(),
    entityType: "BookshopCatalogShare",
    entityId: row.id,
  });
  return row;
}

export async function revokeShare(supplierChurchId: string, id: string, userId: string) {
  const res = await prisma.bookshopCatalogShare.updateMany({ where: { id, supplierChurchId, revokedAt: null }, data: { revokedAt: new Date(), revokedById: userId } });
  if (res.count !== 1) throw new ApiError(404, "Partage introuvable");
  await logAudit({ userId, churchId: supplierChurchId, action: "DELETE", entityType: "BookshopCatalogShare", entityId: id });
}

export async function hasActiveShare(supplierChurchId: string, clientChurchId: string): Promise<boolean> {
  const s = await prisma.bookshopCatalogShare.findFirst({ where: { supplierChurchId, clientChurchId, revokedAt: null }, select: { id: true } });
  return !!s;
}

/** Librairies qui ouvrent leur catalogue à `clientChurchId`. */
export async function sharedSuppliers(clientChurchId: string) {
  const rows = await prisma.bookshopCatalogShare.findMany({
    where: { clientChurchId, revokedAt: null },
    select: { supplier: { select: { id: true, name: true } } },
    orderBy: { supplier: { name: "asc" } },
  });
  return rows.map((r) => r.supplier);
}

/** Catalogue partagé : livres actifs, disponibilité indicative, jamais de quantité. `null` sans partage actif. */
export async function sharedCatalog(supplierChurchId: string, clientChurchId: string) {
  if (!(await hasActiveShare(supplierChurchId, clientChurchId))) return null;
  const [supplier, books, stock, settings] = await Promise.all([
    prisma.church.findUnique({ where: { id: supplierChurchId }, select: { id: true, name: true } }),
    prisma.bookshopBook.findMany({
      where: { churchId: supplierChurchId, active: true },
      select: { id: true, title: true, subtitle: true, series: true, volume: true, author: true, category: true, price: true, isPack: true, coverKey: true, packItems: { select: { quantity: true, book: { select: { title: true, volume: true } } } } },
      orderBy: [{ title: "asc" }, { volume: "asc" }],
    }),
    stockOverview(supplierChurchId),
    prisma.bookshopSettings.findUnique({ where: { churchId: supplierChurchId }, select: { lowStockThreshold: true } }),
  ]);
  const threshold = settings?.lowStockThreshold ?? 3;
  const total = new Map(stock.map((s) => [s.bookId, s.total]));
  return {
    supplier: supplier!,
    books: books.map((b) => ({
      id: b.id,
      title: b.title,
      subtitle: b.subtitle,
      series: b.series,
      volume: b.volume,
      author: b.author,
      category: b.category,
      price: Number(b.price),
      isPack: b.isPack,
      packItems: b.packItems.map((i) => ({ title: bookFullTitle(i.book), quantity: i.quantity })),
      hasCover: !!b.coverKey,
      availability: availabilityOf(total.get(b.id) ?? 0, threshold),
    })),
  };
}
export type BookshopSharedCatalogView = NonNullable<Awaited<ReturnType<typeof sharedCatalog>>>;

/** Couverture d'un livre actif du catalogue partagé (partage actif seulement). */
export async function sharedCover(supplierChurchId: string, clientChurchId: string, bookId: string): Promise<Buffer | null> {
  if (!(await hasActiveShare(supplierChurchId, clientChurchId))) return null;
  const book = await prisma.bookshopBook.findFirst({ where: { id: bookId, churchId: supplierChurchId, active: true }, select: { id: true } });
  return book ? readCover(supplierChurchId, bookId) : null;
}
