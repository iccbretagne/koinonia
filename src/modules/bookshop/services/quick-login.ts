/**
 * Connexion rapide à la caisse par QR code (spec 097, lot 8f, ADR-0037).
 *
 * 1. L'ordinateur de la caisse, déjà connecté avec un compte qui vend, demande une connexion :
 *    il reçoit un **jeton** (mis dans le QR) et un **secret** (gardé dans un cookie de
 *    l'ordinateur). Seules leurs empreintes SHA-256 sont stockées.
 * 2. Le téléphone d'un vendeur, connecté à son compte, lit le QR et **confirme** : la demande
 *    porte désormais son compte.
 * 3. L'ordinateur, qui interroge l'état avec son secret, **consomme** la demande et ouvre une
 *    session au nom du vendeur.
 *
 * Valable 2 minutes, à usage unique (prises conditionnelles), dans l'église de la demande.
 * Photographier le QR ne suffit pas : sans le secret de l'ordinateur, la demande ne s'ouvre pas.
 *
 * **Poste de caisse enregistré** : quand personne n'est connecté sur l'ordinateur (début de
 * journée), seul un poste enregistré une fois par un responsable — clé longue durée dans un
 * cookie, empreinte seule ici — peut demander un code, depuis le lien de démarrage `/caisse`.
 */
import { createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";

export const QUICK_LOGIN_TTL_MS = 2 * 60_000;
/** Les demandes (consommées ou non) sont supprimées après ce délai. */
export const QUICK_LOGIN_PURGE_MS = 24 * 3_600_000;
/** Durée de la session ouverte à la caisse : une journée de service, pas les 30 jours habituels. */
export const QUICK_LOGIN_SESSION_MS = 12 * 3_600_000;

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");

export type QuickLoginStatus = "pending" | "approved" | "expired";

/**
 * Nouvelle demande pour l'ordinateur de la caisse, au nom du compte qui y est connecté ou du poste
 * enregistré ; purge au passage les demandes de plus de 24 h.
 */
export async function createQuickLogin(churchId: string, from: { userId: string } | { tillId: string }, now = new Date()) {
  await prisma.bookshopQuickLogin.deleteMany({ where: { createdAt: { lt: new Date(now.getTime() - QUICK_LOGIN_PURGE_MS) } } });
  const token = secret();
  const deviceSecret = secret();
  const expiresAt = new Date(now.getTime() + QUICK_LOGIN_TTL_MS);
  const row = await prisma.bookshopQuickLogin.create({
    data: {
      churchId,
      createdById: "userId" in from ? from.userId : null,
      tillId: "tillId" in from ? from.tillId : null,
      tokenHash: hash(token),
      deviceSecretHash: hash(deviceSecret),
      expiresAt,
    },
    select: { id: true },
  });
  return { id: row.id, token, deviceSecret, expiresAt };
}

/** Demande lue par le téléphone : église et état seulement (jamais le secret de l'ordinateur). */
export async function quickLoginByToken(token: string, now = new Date()) {
  const row = await prisma.bookshopQuickLogin.findUnique({
    where: { tokenHash: hash(token) },
    select: { id: true, churchId: true, createdById: true, tillId: true, expiresAt: true, approvedAt: true, consumedAt: true },
  });
  if (!row) return null;
  const usable = !row.approvedAt && !row.consumedAt && row.expiresAt > now;
  return { id: row.id, churchId: row.churchId, createdById: row.createdById, tillId: row.tillId, usable };
}

/** Le téléphone confirme : la demande porte son compte. Déjà utilisée ou expirée : 409. */
export async function approveQuickLogin(token: string, userId: string, now = new Date()) {
  const res = await prisma.bookshopQuickLogin.updateMany({
    where: { tokenHash: hash(token), approvedAt: null, consumedAt: null, expiresAt: { gt: now } },
    data: { approvedById: userId, approvedAt: now },
  });
  if (res.count !== 1) throw new ApiError(409, "Ce code a expiré ou a déjà servi : affichez-en un nouveau sur la caisse");
}

/** État vu par l'ordinateur, qui présente son secret. Inconnu ou secret faux : expiré. */
export async function quickLoginStatus(id: string, deviceSecret: string, now = new Date()): Promise<QuickLoginStatus> {
  const row = await prisma.bookshopQuickLogin.findUnique({
    where: { id },
    select: { deviceSecretHash: true, expiresAt: true, approvedAt: true, consumedAt: true },
  });
  if (!row || row.deviceSecretHash !== hash(deviceSecret) || row.consumedAt || row.expiresAt <= now) return "expired";
  return row.approvedAt ? "approved" : "pending";
}

/**
 * L'ordinateur consomme la demande confirmée (une seule fois) et reçoit le compte du vendeur et
 * l'église. Non confirmée, expirée, déjà consommée ou secret faux : 409.
 */
export async function consumeQuickLogin(id: string, deviceSecret: string, now = new Date()) {
  const res = await prisma.bookshopQuickLogin.updateMany({
    where: { id, deviceSecretHash: hash(deviceSecret), approvedAt: { not: null }, consumedAt: null, expiresAt: { gt: now } },
    data: { consumedAt: now },
  });
  if (res.count !== 1) throw new ApiError(409, "Connexion expirée : affichez un nouveau code");
  const row = await prisma.bookshopQuickLogin.findUnique({ where: { id }, select: { approvedById: true, churchId: true, createdById: true, tillId: true } });
  if (!row?.approvedById) throw new ApiError(409, "Connexion expirée : affichez un nouveau code");
  return { userId: row.approvedById, churchId: row.churchId, previousUserId: row.createdById, tillId: row.tillId };
}

// ─── Postes de caisse enregistrés ──────────────────────────────────────────────

/** Enregistre l'ordinateur courant comme poste de caisse : la clé n'est rendue qu'ici, une fois. */
export async function registerTill(churchId: string, name: string, userId: string) {
  const key = secret();
  const row = await prisma.bookshopTill.create({ data: { churchId, name, keyHash: hash(key), createdById: userId }, select: { id: true } });
  return { id: row.id, key };
}

/** Postes de l'église, actifs d'abord ; `current` désigne le poste dont la clé est présentée. */
export async function listTills(churchId: string, current?: { id: string; key: string } | null) {
  const rows = await prisma.bookshopTill.findMany({
    where: { churchId, revokedAt: null },
    select: { id: true, name: true, keyHash: true, createdAt: true, lastUsedAt: true },
    orderBy: { createdAt: "asc" },
  });
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    createdAt: r.createdAt.toISOString(),
    lastUsedAt: r.lastUsedAt?.toISOString() ?? null,
    current: !!current && current.id === r.id && hash(current.key) === r.keyHash,
  }));
}
export type BookshopTillView = Awaited<ReturnType<typeof listTills>>[number];

export async function tillChurchId(id: string): Promise<string | null> {
  const row = await prisma.bookshopTill.findUnique({ where: { id }, select: { churchId: true } });
  return row?.churchId ?? null;
}

/** Retire un poste : son lien de démarrage n'affiche plus de code. */
export async function revokeTill(churchId: string, id: string, userId: string, now = new Date()) {
  const res = await prisma.bookshopTill.updateMany({ where: { id, churchId, revokedAt: null }, data: { revokedAt: now, revokedById: userId } });
  if (res.count !== 1) throw new ApiError(404, "Poste introuvable");
}

/** Poste présenté par le cookie de l'ordinateur : actif et clé exacte, sinon null. */
export async function tillByKey(id: string, key: string) {
  const row = await prisma.bookshopTill.findUnique({ where: { id }, select: { id: true, churchId: true, name: true, keyHash: true, revokedAt: true } });
  if (!row || row.revokedAt || row.keyHash !== hash(key)) return null;
  return { id: row.id, churchId: row.churchId, name: row.name };
}

/** Nom du poste (écran de confirmation du téléphone). */
export async function tillName(id: string): Promise<string | null> {
  const row = await prisma.bookshopTill.findUnique({ where: { id }, select: { name: true } });
  return row?.name ?? null;
}

/** Dernière utilisation du poste (liste des postes). */
export async function touchTill(id: string, now = new Date()) {
  await prisma.bookshopTill.update({ where: { id }, data: { lastUsedAt: now } });
}
