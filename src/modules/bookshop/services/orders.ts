/**
 * Commandes entre églises (spec 097, lot 7, ADR-0036). Une commande a deux côtés, chacun avec son
 * église qui fait foi : l'église **invitée** compose (sachets nominatifs), envoie, annule tant
 * qu'elle n'est pas « Prête » ; l'église **fournisseur** reçoit, prépare, déclare des
 * indisponibilités, remet (une vente chez elle) et encaisse. Le nom complet et le téléphone ne
 * sortent jamais de l'église invitée : le fournisseur ne lit que le libellé « Marie D. ».
 */
import type { BookshopOrderStatus, Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { notifyUsers, notifyUsersWithRole } from "@/lib/notifications";
import { paths } from "@/lib/paths";
import { ORDER_CANCELLABLE, ORDER_RETENTION_DAYS, bagLabel, bookFullTitle, type OrderInput, type OrderSupplyAction, type OrderUpdate } from "../schemas";
import { bookshopTeamUserIds } from "./reservations";
import { createOrderSale, settleOrderSale } from "./sales";
import { hasActiveShare } from "./shares";

export const ANONYMIZED_BAG = "Anonyme";
const OPEN_SUPPLY: BookshopOrderStatus[] = ["RECEIVED", "PREPARING"];

export async function orderSides(id: string) {
  return prisma.bookshopOrder.findUnique({ where: { id }, select: { supplierChurchId: true, clientChurchId: true } });
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

const lineSelect = { id: true, bagId: true, bookId: true, quantity: true, unavailable: true, book: { select: { title: true, volume: true, price: true } } } as const;
const baseSelect = {
  id: true,
  status: true,
  note: true,
  createdAt: true,
  sentAt: true,
  readyAt: true,
  deliveredAt: true,
  settledAt: true,
  settledMethod: true,
  cancelledAt: true,
  supplier: { select: { id: true, name: true } },
  client: { select: { id: true, name: true } },
  createdBy: { select: { name: true } },
  lines: { select: lineSelect },
} as const;
/** Côté invité : sachets complets. */
const clientSelect = { ...baseSelect, bags: { select: { id: true, position: true, fullName: true, phone: true, label: true }, orderBy: { position: "asc" } } } as const;
/** Côté fournisseur : le libellé seul — ni nom complet, ni téléphone. */
const supplierSelect = { ...baseSelect, bags: { select: { id: true, position: true, label: true }, orderBy: { position: "asc" } } } as const;

type Line = Prisma.BookshopOrderLineGetPayload<{ select: typeof lineSelect }>;
type Base = Prisma.BookshopOrderGetPayload<{ select: typeof baseSelect }>;

function serializeBase(o: Base) {
  const titles = new Map<string, { bookId: string; title: string; quantity: number; unavailable: number; unitPrice: number }>();
  for (const l of o.lines) {
    const t = titles.get(l.bookId) ?? { bookId: l.bookId, title: bookFullTitle(l.book), quantity: 0, unavailable: 0, unitPrice: Number(l.book.price) };
    t.quantity += l.quantity;
    t.unavailable += l.unavailable;
    titles.set(l.bookId, t);
  }
  const books = o.lines.reduce((a, l) => a + l.quantity, 0);
  const unavailable = o.lines.reduce((a, l) => a + l.unavailable, 0);
  return {
    id: o.id,
    status: o.status,
    note: o.note,
    createdAt: o.createdAt.toISOString(),
    sentAt: o.sentAt?.toISOString() ?? null,
    readyAt: o.readyAt?.toISOString() ?? null,
    deliveredAt: o.deliveredAt?.toISOString() ?? null,
    settledAt: o.settledAt?.toISOString() ?? null,
    settledMethod: o.settledMethod,
    supplier: o.supplier,
    client: o.client,
    createdBy: o.createdBy?.name ?? null,
    books,
    unavailable,
    total: o.lines.reduce((a, l) => a + Math.round(Number(l.book.price) * 100) * (l.quantity - l.unavailable), 0) / 100,
    titles: [...titles.values()].sort((a, b) => a.title.localeCompare(b.title)),
  };
}
const linesOf = (lines: Line[], bagId: string) =>
  lines.filter((l) => l.bagId === bagId).map((l) => ({ id: l.id, bookId: l.bookId, title: bookFullTitle(l.book), quantity: l.quantity, unavailable: l.unavailable }));

function serializeClient(o: Prisma.BookshopOrderGetPayload<{ select: typeof clientSelect }>) {
  return { ...serializeBase(o), bags: o.bags.map((b) => ({ id: b.id, fullName: b.fullName, phone: b.phone, label: b.label, lines: linesOf(o.lines, b.id) })) };
}
function serializeSupplier(o: Prisma.BookshopOrderGetPayload<{ select: typeof supplierSelect }>) {
  return { ...serializeBase(o), bags: o.bags.map((b) => ({ id: b.id, label: b.label, lines: linesOf(o.lines, b.id) })) };
}
export type BookshopClientOrderView = ReturnType<typeof serializeClient>;
export type BookshopSupplierOrderView = ReturnType<typeof serializeSupplier>;

export async function listClientOrders(clientChurchId: string) {
  const rows = await prisma.bookshopOrder.findMany({ where: { clientChurchId }, select: clientSelect, orderBy: { createdAt: "desc" }, take: 200 });
  return rows.map(serializeClient);
}

export async function getClientOrder(clientChurchId: string, id: string) {
  const o = await prisma.bookshopOrder.findFirst({ where: { id, clientChurchId }, select: clientSelect });
  if (!o) throw new ApiError(404, "Commande introuvable");
  return serializeClient(o);
}

/** Commandes reçues : un brouillon n'est jamais visible du fournisseur. */
export async function listIncomingOrders(supplierChurchId: string) {
  const rows = await prisma.bookshopOrder.findMany({ where: { supplierChurchId, status: { not: "DRAFT" } }, select: supplierSelect, orderBy: { sentAt: "desc" }, take: 200 });
  return rows.map(serializeSupplier);
}

export async function getSupplierOrder(supplierChurchId: string, id: string) {
  const o = await prisma.bookshopOrder.findFirst({ where: { id, supplierChurchId, status: { not: "DRAFT" } }, select: supplierSelect });
  if (!o) throw new ApiError(404, "Commande introuvable");
  return serializeSupplier(o);
}

// ─── Côté invité ──────────────────────────────────────────────────────────────

async function assertBooks(supplierChurchId: string, input: OrderUpdate) {
  const ids = [...new Set(input.bags.flatMap((b) => b.lines.map((l) => l.bookId)))];
  const found = await prisma.bookshopBook.count({ where: { id: { in: ids }, churchId: supplierChurchId, active: true } });
  if (found !== ids.length) throw new ApiError(400, "Livre introuvable dans le catalogue partagé");
}

async function writeBags(tx: Prisma.TransactionClient, orderId: string, input: OrderUpdate) {
  for (const [position, bag] of input.bags.entries()) {
    await tx.bookshopOrderBag.create({
      data: {
        orderId,
        position,
        fullName: bag.fullName,
        phone: bag.phone,
        label: bagLabel(bag.fullName),
        lines: { create: bag.lines.map((l) => ({ orderId, bookId: l.bookId, quantity: l.quantity })) },
      },
    });
  }
}

const booksOf = (input: OrderUpdate) => input.bags.reduce((a, b) => a + b.lines.reduce((x, l) => x + l.quantity, 0), 0);

export async function createOrder(clientChurchId: string, input: OrderInput, userId: string) {
  if (!(await hasActiveShare(input.supplierChurchId, clientChurchId))) throw new ApiError(404, "Catalogue non partagé");
  await assertBooks(input.supplierChurchId, input);
  const id = await prisma.$transaction(async (tx) => {
    const order = await tx.bookshopOrder.create({ data: { supplierChurchId: input.supplierChurchId, clientChurchId, note: input.note, createdById: userId }, select: { id: true } });
    await writeBags(tx, order.id, input);
    return order.id;
  });
  // Journal sans nom de fidèle : nombres seulement.
  await logAudit({ userId, churchId: clientChurchId, action: "CREATE", entityType: "BookshopOrder", entityId: id, details: { supplierChurchId: input.supplierChurchId, bags: input.bags.length, books: booksOf(input) } });
  return getClientOrder(clientChurchId, id);
}

export async function updateOrder(clientChurchId: string, id: string, input: OrderUpdate, userId: string) {
  const o = await prisma.bookshopOrder.findFirst({ where: { id, clientChurchId }, select: { status: true, supplierChurchId: true } });
  if (!o) throw new ApiError(404, "Commande introuvable");
  if (o.status !== "DRAFT") throw new ApiError(409, "Seul un brouillon se modifie");
  await assertBooks(o.supplierChurchId, input);
  await prisma.$transaction(async (tx) => {
    const res = await tx.bookshopOrder.updateMany({ where: { id, clientChurchId, status: "DRAFT" }, data: { note: input.note } });
    if (res.count !== 1) throw new ApiError(409, "Seul un brouillon se modifie");
    await tx.bookshopOrderBag.deleteMany({ where: { orderId: id } });
    await writeBags(tx, id, input);
  });
  await logAudit({ userId, churchId: clientChurchId, action: "UPDATE", entityType: "BookshopOrder", entityId: id, details: { bags: input.bags.length, books: booksOf(input) } });
  return getClientOrder(clientChurchId, id);
}

async function notifyTeam(churchId: string, extra: string[], notification: Parameters<typeof notifyUsers>[1]) {
  const users = [...new Set([...extra, ...(await bookshopTeamUserIds(churchId))])];
  if (users.length) await notifyUsers(users, notification);
  else await notifyUsersWithRole(churchId, "ADMIN", notification);
}

export async function clientOrderAction(clientChurchId: string, id: string, action: "send" | "cancel", userId: string) {
  const o = await prisma.bookshopOrder.findFirst({ where: { id, clientChurchId }, select: { status: true, supplierChurchId: true, client: { select: { name: true } }, _count: { select: { lines: true } } } });
  if (!o) throw new ApiError(404, "Commande introuvable");
  const now = new Date();
  if (action === "send") {
    if (!o._count.lines) throw new ApiError(400, "Commande vide");
    if (!(await hasActiveShare(o.supplierChurchId, clientChurchId))) throw new ApiError(409, "Le catalogue n'est plus partagé avec votre église");
    const res = await prisma.bookshopOrder.updateMany({ where: { id, clientChurchId, status: "DRAFT" }, data: { status: "SENT", sentAt: now } });
    if (res.count !== 1) throw new ApiError(409, "Commande déjà envoyée");
    await notifyTeam(o.supplierChurchId, [], {
      domain: "bookshop",
      type: "BOOKSHOP_ORDER_SENT",
      title: "Nouvelle commande d'église",
      message: `${o.client.name} a envoyé une commande à la librairie.`,
      link: paths.bookshop.commandes(),
      entityType: "BookshopOrder",
      entityId: id,
    });
  } else {
    const res = await prisma.bookshopOrder.updateMany({ where: { id, clientChurchId, status: { in: [...ORDER_CANCELLABLE] } }, data: { status: "CANCELLED", cancelledAt: now, closedAt: now } });
    if (res.count !== 1) throw new ApiError(409, "Une commande prête ou remise ne s'annule plus");
    if (o.status !== "DRAFT") {
      await notifyTeam(o.supplierChurchId, [], {
        domain: "bookshop",
        type: "BOOKSHOP_ORDER_CANCELLED",
        title: "Commande d'église annulée",
        message: `${o.client.name} a annulé sa commande.`,
        link: paths.bookshop.commandes(),
        entityType: "BookshopOrder",
        entityId: id,
      });
    }
  }
  await logAudit({ userId, churchId: clientChurchId, action: "UPDATE", entityType: "BookshopOrder", entityId: id, details: { action } });
  return getClientOrder(clientChurchId, id);
}

// ─── Côté fournisseur ─────────────────────────────────────────────────────────

async function transition(supplierChurchId: string, id: string, from: BookshopOrderStatus[], data: Prisma.BookshopOrderUpdateManyMutationInput, message: string) {
  const res = await prisma.bookshopOrder.updateMany({ where: { id, supplierChurchId, status: { in: from } }, data });
  if (res.count !== 1) throw new ApiError(409, message);
}

export async function supplyOrderAction(supplierChurchId: string, id: string, input: OrderSupplyAction, userId: string) {
  const o = await prisma.bookshopOrder.findFirst({
    where: { id, supplierChurchId, status: { not: "DRAFT" } },
    select: { status: true, clientChurchId: true, createdById: true, saleId: true, client: { select: { name: true } }, supplier: { select: { name: true } }, lines: { select: { id: true, bookId: true, quantity: true, unavailable: true } } },
  });
  if (!o) throw new ApiError(404, "Commande introuvable");
  const now = new Date();
  const notifyClient = (type: string, title: string, message: string) =>
    notifyTeam(o.clientChurchId, o.createdById ? [o.createdById] : [], { domain: "bookshop", type, title, message, link: paths.bookshop.commandes(), entityType: "BookshopOrder", entityId: id });

  switch (input.action) {
    case "receive":
      await transition(supplierChurchId, id, ["SENT"], { status: "RECEIVED", receivedAt: now }, "Commande déjà reçue");
      break;
    case "prepare":
      await transition(supplierChurchId, id, ["SENT", "RECEIVED"], { status: "PREPARING", receivedAt: o.status === "SENT" ? now : undefined }, "Commande déjà en préparation ou close");
      break;
    case "unavailable": {
      if (![...OPEN_SUPPLY, "SENT"].includes(o.status)) throw new ApiError(409, "Commande déjà prête ou close");
      const lines = new Map(o.lines.map((l) => [l.id, l]));
      for (const l of input.lines) {
        const line = lines.get(l.lineId);
        if (!line) throw new ApiError(400, "Ligne introuvable");
        if (l.unavailable > line.quantity) throw new ApiError(400, "Plus d'indisponibles que d'exemplaires commandés");
      }
      await prisma.$transaction(input.lines.map((l) => prisma.bookshopOrderLine.update({ where: { id: l.lineId }, data: { unavailable: l.unavailable } })));
      break;
    }
    case "ready": {
      await transition(supplierChurchId, id, ["SENT", ...OPEN_SUPPLY], { status: "READY", readyAt: now }, "Commande déjà prête ou close");
      const missing = o.lines.reduce((a, l) => a + l.unavailable, 0);
      await notifyClient(
        "BOOKSHOP_ORDER_READY",
        missing ? "Commande prête, avec des indisponibilités" : "Commande prête",
        `La librairie de ${o.supplier.name} a préparé votre commande${missing ? ` ; ${missing} exemplaire${missing > 1 ? "s" : ""} indisponible${missing > 1 ? "s" : ""}` : ""}.`
      );
      break;
    }
    case "deliver": {
      if (o.status !== "READY") throw new ApiError(409, "Seule une commande prête se remet");
      const byBook = new Map<string, number>();
      for (const l of o.lines) if (l.quantity > l.unavailable) byBook.set(l.bookId, (byBook.get(l.bookId) ?? 0) + l.quantity - l.unavailable);
      if (!byBook.size) throw new ApiError(409, "Rien à remettre : tout est indisponible");
      // La remise est une vente chez le fournisseur (ADR-0036, 5) : stock, sommes dues et statistiques.
      await createOrderSale(
        supplierChurchId,
        { id, clientChurchId: o.clientChurchId, clientName: o.client.name, lines: [...byBook].map(([bookId, quantity]) => ({ bookId, quantity })) },
        userId,
        async (tx, saleId) => {
          const res = await tx.bookshopOrder.updateMany({ where: { id, supplierChurchId, status: "READY" }, data: { status: "DELIVERED", deliveredAt: now, saleId } });
          if (res.count !== 1) throw new ApiError(409, "Commande déjà remise");
        }
      );
      await notifyClient("BOOKSHOP_ORDER_DELIVERED", "Commande remise", `La librairie de ${o.supplier.name} a remis votre commande.`);
      break;
    }
    case "settle": {
      if (o.status !== "DELIVERED" || !o.saleId) throw new ApiError(409, "Seule une commande remise se règle");
      const saleId = o.saleId;
      await prisma.$transaction(async (tx) => {
        const res = await tx.bookshopOrder.updateMany({ where: { id, supplierChurchId, status: "DELIVERED" }, data: { status: "SETTLED", settledAt: now, settledMethod: input.method, closedAt: now } });
        if (res.count !== 1) throw new ApiError(409, "Commande déjà réglée");
        await settleOrderSale(tx, saleId, input.method);
      });
      break;
    }
  }
  await logAudit({ userId, churchId: supplierChurchId, action: "UPDATE", entityType: "BookshopOrder", entityId: id, details: { ...input } });
  return getSupplierOrder(supplierChurchId, id);
}

/** Commandes closes depuis 365 jours : noms, téléphones et libellés effacés (deux côtés). */
export async function anonymizeOrders(now = new Date()) {
  const before = new Date(now.getTime() - ORDER_RETENTION_DAYS * 86_400_000);
  const where = { closedAt: { lt: before }, anonymizedAt: null };
  const bags = await prisma.bookshopOrderBag.updateMany({ where: { order: where }, data: { fullName: ANONYMIZED_BAG, phone: null, label: ANONYMIZED_BAG } });
  const orders = await prisma.bookshopOrder.updateMany({ where, data: { anonymizedAt: now, note: null } });
  return { ordersAnonymized: orders.count, bagsAnonymized: bags.count };
}
