/**
 * Réservations de la librairie (spec 097, lot 5) : prises au comptoir ou depuis la vitrine
 * publique. Une réservation ne bloque aucun stock ; elle devient une vente à la remise (la vente
 * la passe « Remise », voir `createSale`). Aucun nom de client n'entre dans une notification ni
 * dans le journal ; les données sont anonymisées 365 jours après la clôture.
 */
import type { BookshopReservationSource, BookshopReservationStatus } from "@/generated/prisma/client";
import { DEPT_FN } from "@/lib/department-functions";
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { sendEmail } from "@/lib/email";
import { notifyUsers, notifyUsersWithRole } from "@/lib/notifications";
import { paths } from "@/lib/paths";
import { RESERVATION_RETENTION_DAYS, bookFullTitle, type ReservationInput, type ReservationUpdate } from "../schemas";
import { purgeBaskets } from "./baskets";
import { stockOverview } from "./stock";

const OPEN: BookshopReservationStatus[] = ["PENDING", "READY"];
export const ANONYMIZED_NAME = "Client anonymisé";

const select = {
  id: true,
  source: true,
  status: true,
  customerName: true,
  email: true,
  phone: true,
  note: true,
  consentAt: true,
  readyAt: true,
  closedAt: true,
  saleId: true,
  anonymizedAt: true,
  createdAt: true,
  createdBy: { select: { name: true } },
  lines: { select: { id: true, bookId: true, quantity: true, book: { select: { title: true, volume: true, author: true, price: true, active: true } } } },
} as const;

type Row = NonNullable<Awaited<ReturnType<typeof findRow>>>;
const findRow = (churchId: string, id: string) => prisma.bookshopReservation.findFirst({ where: { id, churchId }, select });

function serialize(r: Row, stock?: Map<string, number>) {
  return {
    id: r.id,
    source: r.source,
    status: r.status,
    customerName: r.customerName,
    email: r.email,
    phone: r.phone,
    note: r.note,
    consentAt: r.consentAt?.toISOString() ?? null,
    readyAt: r.readyAt?.toISOString() ?? null,
    closedAt: r.closedAt?.toISOString() ?? null,
    saleId: r.saleId,
    anonymized: !!r.anonymizedAt,
    createdAt: r.createdAt.toISOString(),
    createdBy: r.createdBy?.name ?? null,
    lines: r.lines.map((l) => ({
      id: l.id,
      bookId: l.bookId,
      quantity: l.quantity,
      title: bookFullTitle(l.book),
      author: l.book.author,
      price: Number(l.book.price),
      active: l.book.active,
      inStock: stock ? (stock.get(l.bookId) ?? 0) >= l.quantity : null,
    })),
  };
}
export type BookshopReservationView = ReturnType<typeof serialize>;

export async function reservationChurchId(id: string): Promise<string | null> {
  const r = await prisma.bookshopReservation.findUnique({ where: { id }, select: { churchId: true } });
  return r?.churchId ?? null;
}

async function stockMap(churchId: string) {
  return new Map((await stockOverview(churchId)).map((s) => [s.bookId, s.total]));
}

export async function listReservations(churchId: string, { status }: { status?: BookshopReservationStatus } = {}) {
  const [rows, stock] = await Promise.all([
    prisma.bookshopReservation.findMany({
      where: { churchId, ...(status ? { status } : { OR: [{ status: { in: OPEN } }, { closedAt: { gte: new Date(Date.now() - 30 * 86_400_000) } }] }) },
      select,
      orderBy: [{ createdAt: "desc" }],
      take: 300,
    }),
    stockMap(churchId),
  ]);
  return rows.map((r) => serialize(r, stock));
}

export async function getReservation(churchId: string, id: string) {
  const row = await findRow(churchId, id);
  if (!row) throw new ApiError(404, "Réservation introuvable");
  return serialize(row, await stockMap(churchId));
}

async function checkBooks(churchId: string, lines: { bookId: string }[]) {
  const ids = [...new Set(lines.map((l) => l.bookId))];
  const found = await prisma.bookshopBook.count({ where: { id: { in: ids }, churchId, active: true } });
  if (found !== ids.length) throw new ApiError(400, "Livre introuvable dans le catalogue");
}

/** Comptes de l'équipe librairie (responsables, adjoints, membres liés) ; à défaut, les Admins. */
export async function bookshopTeamUserIds(churchId: string): Promise<string[]> {
  const depts = await prisma.department.findMany({ where: { function: DEPT_FN.LIBRAIRIE, ministry: { churchId } }, select: { id: true } });
  const deptIds = depts.map((d) => d.id);
  if (!deptIds.length) return [];
  const [heads, links] = await Promise.all([
    prisma.userDepartment.findMany({ where: { departmentId: { in: deptIds }, userChurchRole: { churchId } }, select: { userChurchRole: { select: { userId: true } } } }),
    prisma.memberUserLink.findMany({ where: { churchId, member: { departments: { some: { departmentId: { in: deptIds } } } } }, select: { userId: true } }),
  ]);
  return [...new Set([...heads.map((h) => h.userChurchRole.userId), ...links.map((l) => l.userId)])];
}

interface CreateOptions {
  source: BookshopReservationSource;
  userId: string | null;
  consentAt?: Date | null;
}

export async function createReservation(churchId: string, input: ReservationInput, opts: CreateOptions) {
  await checkBooks(churchId, input.lines);
  const row = await prisma.bookshopReservation.create({
    data: {
      churchId,
      source: opts.source,
      customerName: input.customerName,
      email: input.email,
      phone: input.phone,
      note: input.note,
      consentAt: opts.consentAt ?? null,
      createdById: opts.userId,
      lines: { create: input.lines.map((l) => ({ bookId: l.bookId, quantity: l.quantity })) },
    },
    select: { id: true },
  });
  const books = input.lines.reduce((a, l) => a + l.quantity, 0);
  // Vitrine : pas de compte, pas de journal (la réservation elle-même fait foi).
  if (opts.userId) await logAudit({ userId: opts.userId, churchId, action: "CREATE", entityType: "BookshopReservation", entityId: row.id, details: { source: opts.source, books } });
  if (opts.source === "ONLINE") {
    const notification = {
      domain: "bookshop",
      type: "BOOKSHOP_RESERVATION_ONLINE",
      title: "Nouvelle réservation en ligne",
      message: `Une réservation de ${books} livre${books > 1 ? "s" : ""} attend l'équipe de la librairie.`,
      link: paths.bookshop.reservations(),
      entityType: "BookshopReservation",
      entityId: row.id,
    };
    const team = await bookshopTeamUserIds(churchId);
    if (team.length) await notifyUsers(team, notification);
    else await notifyUsersWithRole(churchId, "ADMIN", notification);
  }
  return row;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Email au client (sans compte : `sendEmail` direct, liste blanche). Erreurs avalées. */
async function emailCustomer(churchId: string, reservationId: string, kind: "received" | "ready") {
  const r = await prisma.bookshopReservation.findFirst({
    where: { id: reservationId, churchId },
    select: { email: true, customerName: true, church: { select: { name: true } }, lines: { select: { quantity: true, book: { select: { title: true, volume: true } } } } },
  });
  if (!r?.email) return;
  const list = r.lines.map((l) => `<li>${esc(bookFullTitle(l.book))}${l.quantity > 1 ? ` × ${l.quantity}` : ""}</li>`).join("");
  const church = esc(r.church.name);
  const intro =
    kind === "ready"
      ? `Bonne nouvelle : votre réservation est disponible à la librairie de ${church}. Vous pouvez venir la retirer.`
      : `La librairie de ${church} a bien reçu votre réservation. Vous serez prévenu(e) dès qu'elle sera disponible.`;
  try {
    await sendEmail({
      to: r.email,
      subject: kind === "ready" ? `Votre réservation est disponible — ${r.church.name}` : `Réservation reçue — ${r.church.name}`,
      html: `<p>Bonjour ${esc(r.customerName)},</p><p>${intro}</p><ul>${list}</ul><p style="color:#666;font-size:13px">Vos coordonnées servent seulement à suivre cette réservation ; elles sont effacées ${RESERVATION_RETENTION_DAYS} jours après sa clôture.</p>`,
    });
  } catch (e) {
    console.error("[bookshop] email de réservation non envoyé", e);
  }
}

export async function acknowledgeOnlineReservation(churchId: string, reservationId: string) {
  await emailCustomer(churchId, reservationId, "received");
}

/** Transitions : en attente ⇄ disponible (le client est prévenu), annulation. Close ⇒ 409. */
export async function updateReservation(churchId: string, id: string, input: ReservationUpdate, userId: string, now = new Date()) {
  const current = await prisma.bookshopReservation.findFirst({ where: { id, churchId }, select: { status: true } });
  if (!current) throw new ApiError(404, "Réservation introuvable");
  if (!OPEN.includes(current.status)) throw new ApiError(409, "Réservation close");
  const data: Record<string, unknown> = {};
  if (input.note !== undefined) data.note = input.note;
  if (input.status && input.status !== current.status) {
    data.status = input.status;
    if (input.status === "READY") data.readyAt = now;
    if (input.status === "PENDING") data.readyAt = null;
    if (input.status === "CANCELLED") data.closedAt = now;
  }
  const res = await prisma.bookshopReservation.updateMany({ where: { id, churchId, status: { in: OPEN } }, data });
  if (res.count !== 1) throw new ApiError(409, "Réservation close");
  await logAudit({ userId, churchId, action: "UPDATE", entityType: "BookshopReservation", entityId: id, details: { status: input.status ?? current.status } });
  if (data.status === "READY") await emailCustomer(churchId, id, "ready");
  return getReservation(churchId, id);
}

/** Anonymise les réservations closes depuis plus de 365 jours (tâche cron quotidienne). */
export async function anonymizeReservations(now = new Date()) {
  const before = new Date(now.getTime() - RESERVATION_RETENTION_DAYS * 86_400_000);
  const res = await prisma.bookshopReservation.updateMany({
    where: { closedAt: { lt: before }, anonymizedAt: null },
    data: { customerName: ANONYMIZED_NAME, email: null, phone: null, note: null, anonymizedAt: now },
  });
  return { anonymized: res.count };
}

/** Tâche cron quotidienne de la librairie : anonymisation des réservations et commandes, purge des paniers. */
export async function runBookshopMaintenance(now = new Date()) {
  const { anonymizeOrders } = await import("./orders");
  return { ...(await anonymizeReservations(now)), ...(await purgeBaskets(now)), ...(await anonymizeOrders(now)) };
}

