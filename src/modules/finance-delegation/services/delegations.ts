/**
 * Vie d'une délégation de pilotage financier (spec 107, ADR-0040).
 *
 * Deux chemins : l'Admin de l'église qui confie choisit les droits et obtient un **code à usage
 * unique** (24 h, empreinte seule en base) que l'église qui pilote accepte en choisissant les
 * personnes ; ou le Super Admin met tout en place directement. Dans les deux cas, chaque
 * changement est journalisé des deux côtés et tous les Admins des deux églises sont prévenus.
 */
import { createHash, randomInt } from "node:crypto";
import { Prisma } from "@/generated/prisma/client";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { notifyUsers } from "@/lib/notifications";
import { paths } from "@/lib/paths";
import { prisma } from "@/lib/prisma";
import { normalizeCapabilities } from "../schemas";
import { declaredCapabilities, storedCapabilities } from "./rights";

export const CODE_TTL_MS = 24 * 3_600_000;
/** Sans 0/O, 1/I/L : se dicte et se recopie sans erreur. */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const INVALID_CODE = "Code inconnu, expiré ou déjà utilisé";

const hash = (code: string) => createHash("sha256").update(code).digest("hex");
const newCode = () => Array.from({ length: 12 }, () => ALPHABET[randomInt(ALPHABET.length)]).join("");
const formatCode = (code: string) => code.match(/.{4}/g)!.join("-");

export interface People {
  allAccountants: boolean;
  memberIds: string[];
}

export interface DelegationView {
  id: string;
  status: "PENDING" | "ACTIVE";
  owner: { id: string; name: string };
  delegate: { id: string; name: string } | null;
  capabilities: string[];
  allAccountants: boolean;
  members: { userId: string; name: string }[];
  codeExpiresAt: string | null;
  activatedAt: string | null;
}

const viewSelect = {
  id: true,
  status: true,
  capabilities: true,
  allAccountants: true,
  codeExpiresAt: true,
  activatedAt: true,
  owner: { select: { id: true, name: true } },
  delegate: { select: { id: true, name: true } },
  members: { select: { userId: true, user: { select: { name: true, displayName: true } } }, orderBy: { createdAt: "asc" } },
} satisfies Prisma.FinanceDelegationSelect;

type Row = Prisma.FinanceDelegationGetPayload<{ select: typeof viewSelect }>;

const personName = (u: { name: string | null; displayName: string | null }) => u.displayName ?? u.name ?? "Compte sans nom";

function view(row: Row): DelegationView {
  return {
    id: row.id,
    status: row.status === "ACTIVE" ? "ACTIVE" : "PENDING",
    owner: row.owner,
    delegate: row.delegate,
    capabilities: storedCapabilities(row.capabilities),
    allAccountants: row.allAccountants,
    members: row.members.map((m) => ({ userId: m.userId, name: personName(m.user) })),
    codeExpiresAt: row.codeExpiresAt?.toISOString() ?? null,
    activatedAt: row.activatedAt?.toISOString() ?? null,
  };
}

/** Ce qu'une église confie (une seule délégation vivante) et les comptes qu'elle pilote. */
export async function getChurchDelegations(churchId: string, now = new Date()) {
  const rows = await prisma.financeDelegation.findMany({
    where: {
      OR: [
        { ownerChurchId: churchId, OR: [{ status: "ACTIVE" }, { status: "PENDING", codeExpiresAt: { gt: now } }] },
        { delegateChurchId: churchId, status: "ACTIVE" },
      ],
    },
    select: viewSelect,
    orderBy: { createdAt: "asc" },
  });
  const views = rows.map(view);
  return {
    given: views.find((v) => v.owner.id === churchId) ?? null,
    received: views.filter((v) => v.delegate?.id === churchId),
  };
}

/** Comptes de l'église qui peuvent piloter : ceux qui y traitent déjà la comptabilité. */
export async function listEligiblePeople(churchId: string) {
  const { rolePermissions } = await import("@/lib/registry");
  const roles = Object.keys(rolePermissions).filter((r) => rolePermissions[r].includes("accounting:manage") && r !== "SUPER_ADMIN");
  const rows = await prisma.userChurchRole.findMany({
    where: { churchId, role: { in: roles as never[] } },
    select: { userId: true, role: true, user: { select: { name: true, displayName: true } } },
  });
  const people = new Map<string, { userId: string; name: string; accountant: boolean }>();
  for (const r of rows) {
    const known = people.get(r.userId);
    people.set(r.userId, { userId: r.userId, name: personName(r.user), accountant: r.role === "ACCOUNTANT" || !!known?.accountant });
  }
  return [...people.values()].sort((a, b) => a.name.localeCompare(b.name, "fr"));
}

async function checkPeople(churchId: string, { allAccountants, memberIds }: People): Promise<string[]> {
  const ids = [...new Set(memberIds)];
  if (!allAccountants && ids.length === 0) throw new ApiError(400, "Choisissez au moins une personne, ou toute l'équipe compta");
  if (ids.length > 0) {
    const eligible = new Set((await listEligiblePeople(churchId)).map((p) => p.userId));
    if (ids.some((id) => !eligible.has(id))) {
      throw new ApiError(400, "Une personne choisie ne traite pas la comptabilité de l'église qui pilote");
    }
  }
  return ids;
}

async function checkCapabilities(keys: string[]): Promise<string[]> {
  const declared = await declaredCapabilities();
  const known = new Set(declared.map((c) => c.key));
  if (keys.some((k) => !known.has(k))) throw new ApiError(400, "Droit inconnu ou non délégable");
  return normalizeCapabilities(keys, declared);
}

const isUniqueViolation = (error: unknown) => error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";

// ── Journal et notifications ─────────────────────────────────────────────────

interface Change {
  id: string;
  ownerChurchId: string;
  delegateChurchId: string | null;
  event: string;
  details?: Record<string, unknown>;
}

async function record(userId: string, action: "CREATE" | "UPDATE" | "DELETE", change: Change) {
  for (const churchId of [change.ownerChurchId, change.delegateChurchId]) {
    if (!churchId) continue;
    await logAudit({
      userId,
      churchId,
      action,
      entityType: "FinanceDelegation",
      entityId: change.id,
      details: { event: change.event, ownerChurchId: change.ownerChurchId, delegateChurchId: change.delegateChurchId, ...change.details },
    });
  }
}

/** Tous les Admins des églises concernées, et les personnes désignées en plus, chacun une fois. */
async function announce(
  change: Pick<Change, "ownerChurchId" | "delegateChurchId">,
  { title, message, alsoIds = [] }: { title: string; message: string; alsoIds?: string[] }
) {
  const admins = await prisma.userChurchRole.findMany({
    where: { role: "ADMIN", churchId: { in: [change.ownerChurchId, change.delegateChurchId].filter((c): c is string => !!c) } },
    select: { userId: true, churchId: true },
  });
  const seen = new Set<string>();
  const send = async (userIds: string[], link: string) => {
    const fresh = [...new Set(userIds)].filter((id) => !seen.has(id));
    fresh.forEach((id) => seen.add(id));
    if (fresh.length > 0) {
      await notifyUsers(fresh, { domain: "finance-delegation", type: "FINANCE_DELEGATION", title, message, link }).catch(() => {});
    }
  };
  // Chaque Admin arrive sur les paramètres de sa propre église.
  for (const churchId of [change.ownerChurchId, change.delegateChurchId]) {
    if (churchId) await send(admins.filter((a) => a.churchId === churchId).map((a) => a.userId), paths.admin.church(churchId));
  }
  await send(alsoIds, paths.accounting.regional());
}

async function labelsOf(keys: string[]) {
  const declared = await declaredCapabilities();
  return declared.filter((c) => keys.includes(c.key)).map((c) => c.label.toLowerCase()).join(", ");
}

/** Comptes désignés, équipe compta comprise, pour les prévenir. */
async function designatedIds(delegateChurchId: string, { allAccountants, memberIds }: People) {
  if (!allAccountants) return memberIds;
  const accountants = await prisma.userChurchRole.findMany({
    where: { churchId: delegateChurchId, role: "ACCOUNTANT" },
    select: { userId: true },
  });
  return [...new Set([...memberIds, ...accountants.map((a) => a.userId)])];
}

// ── Mise en place ────────────────────────────────────────────────────────────

async function churchName(id: string) {
  const church = await prisma.church.findUnique({ where: { id }, select: { name: true } });
  if (!church) throw new ApiError(404, "Église introuvable");
  return church.name;
}

/** Une délégation active bloque ; une attente précédente (expirée ou non) est remplacée. */
async function clearPending(tx: Prisma.TransactionClient, ownerChurchId: string, userId: string, now: Date) {
  const live = await tx.financeDelegation.findUnique({ where: { liveKey: ownerChurchId }, select: { id: true, status: true } });
  if (!live) return;
  if (live.status === "ACTIVE") throw new ApiError(409, "Les comptes de cette église sont déjà confiés : mettez-y fin d'abord");
  await tx.financeDelegation.update({
    where: { id: live.id },
    data: { status: "REVOKED", liveKey: null, codeHash: null, revokedAt: now, revokedById: userId },
  });
}

/** L'Admin de l'église prépare la délégation ; le code n'est rendu qu'ici, une seule fois. */
export async function createDelegationCode(ownerChurchId: string, capabilities: string[], userId: string, now = new Date()) {
  const keys = await checkCapabilities(capabilities);
  const owner = await churchName(ownerChurchId);
  const code = newCode();
  const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      await clearPending(tx, ownerChurchId, userId, now);
      const row = await tx.financeDelegation.create({
        data: { ownerChurchId, liveKey: ownerChurchId, capabilities: keys, codeHash: hash(code), codeExpiresAt: expiresAt, createdById: userId },
        select: { id: true },
      });
      return row.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(409, "Une délégation vient d'être créée pour cette église");
    throw error;
  }
  const change = { id, ownerChurchId, delegateChurchId: null, event: "code_created", details: { capabilities: keys } };
  await record(userId, "CREATE", change);
  await announce(change, {
    title: "Pilotage financier : code créé",
    message: `Un code permet de confier les comptes de ${owner} à une autre église. Il expire dans 24 heures.`,
  });
  return { id, code: formatCode(code), expiresAt: expiresAt.toISOString() };
}

async function findPending(code: string, churchId: string, now: Date) {
  const row = await prisma.financeDelegation.findUnique({
    where: { codeHash: hash(code) },
    select: { id: true, status: true, ownerChurchId: true, codeExpiresAt: true, capabilities: true, owner: { select: { name: true } } },
  });
  // Même réponse dans tous les cas : ne jamais révéler l'état d'un code.
  if (row?.status !== "PENDING" || !row.codeExpiresAt || row.codeExpiresAt <= now) throw new ApiError(404, INVALID_CODE);
  if (row.ownerChurchId === churchId) throw new ApiError(400, "Une église ne peut pas se confier ses propres comptes");
  return row;
}

/** Ce que l'église qui pilote s'apprête à accepter : rien n'est modifié. */
export async function previewDelegation(code: string, churchId: string, now = new Date()) {
  const row = await findPending(code, churchId, now);
  return { owner: row.owner.name, capabilities: storedCapabilities(row.capabilities) };
}

/** Accepte le code au nom de `churchId` ; usage unique garanti par une prise conditionnelle. */
export async function acceptDelegation(code: string, churchId: string, people: People, userId: string, now = new Date()) {
  const row = await findPending(code, churchId, now);
  const memberIds = await checkPeople(churchId, people);
  await prisma.$transaction(async (tx) => {
    const taken = await tx.financeDelegation.updateMany({
      where: { id: row.id, status: "PENDING", codeHash: hash(code), codeExpiresAt: { gt: now } },
      data: { status: "ACTIVE", delegateChurchId: churchId, codeHash: null, codeExpiresAt: null, allAccountants: people.allAccountants, acceptedById: userId, activatedAt: now },
    });
    if (taken.count !== 1) throw new ApiError(404, INVALID_CODE);
    await tx.financeDelegationMember.createMany({ data: memberIds.map((id) => ({ delegationId: row.id, userId: id, addedById: userId })) });
  });
  await activated({ id: row.id, ownerChurchId: row.ownerChurchId, delegateChurchId: churchId }, storedCapabilities(row.capabilities), { ...people, memberIds }, userId, "accepted");
  return { id: row.id };
}

/** Mise en place directe par le Super Admin, sans code. */
export async function createDirectDelegation(
  input: { ownerChurchId: string; delegateChurchId: string; capabilities: string[] } & People,
  userId: string,
  now = new Date()
) {
  const { ownerChurchId, delegateChurchId } = input;
  if (ownerChurchId === delegateChurchId) throw new ApiError(400, "Une église ne peut pas se confier ses propres comptes");
  const keys = await checkCapabilities(input.capabilities);
  await Promise.all([churchName(ownerChurchId), churchName(delegateChurchId)]);
  const memberIds = await checkPeople(delegateChurchId, input);
  let id: string;
  try {
    id = await prisma.$transaction(async (tx) => {
      await clearPending(tx, ownerChurchId, userId, now);
      const row = await tx.financeDelegation.create({
        data: {
          ownerChurchId,
          delegateChurchId,
          liveKey: ownerChurchId,
          status: "ACTIVE",
          capabilities: keys,
          allAccountants: input.allAccountants,
          createdById: userId,
          acceptedById: userId,
          activatedAt: now,
          members: { create: memberIds.map((m) => ({ userId: m, addedById: userId })) },
        },
        select: { id: true },
      });
      return row.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw new ApiError(409, "Une délégation vient d'être créée pour cette église");
    throw error;
  }
  await activated({ id, ownerChurchId, delegateChurchId }, keys, { allAccountants: input.allAccountants, memberIds }, userId, "created_by_super_admin");
  return { id };
}

async function activated(
  ids: { id: string; ownerChurchId: string; delegateChurchId: string },
  capabilities: string[],
  people: People,
  userId: string,
  event: string
) {
  const [owner, delegate, labels, alsoIds] = await Promise.all([
    churchName(ids.ownerChurchId),
    churchName(ids.delegateChurchId),
    labelsOf(capabilities),
    designatedIds(ids.delegateChurchId, people),
  ]);
  await record(userId, event === "accepted" ? "UPDATE" : "CREATE", {
    ...ids,
    event,
    details: { capabilities, allAccountants: people.allAccountants, memberIds: people.memberIds },
  });
  await announce(ids, {
    title: "Pilotage financier en place",
    message: `${delegate} tient désormais les comptes de ${owner} : ${labels}.`,
    alsoIds,
  });
}

// ── Changement et fin ────────────────────────────────────────────────────────

/** Les deux églises d'une délégation vivante ; 404 sinon. */
export async function loadLiveDelegation(id: string) {
  const row = await prisma.financeDelegation.findUnique({
    where: { id },
    select: { id: true, status: true, ownerChurchId: true, delegateChurchId: true, capabilities: true, allAccountants: true, members: { select: { userId: true } } },
  });
  if (!row || row.status === "REVOKED") throw new ApiError(404, "Délégation introuvable");
  return row;
}

/** Droits (église qui confie) et personnes (église qui pilote) ; l'appelant vérifie chaque côté. */
export async function updateDelegation(id: string, input: { capabilities?: string[]; people?: People }, userId: string) {
  const row = await loadLiveDelegation(id);
  if (row.status !== "ACTIVE" || !row.delegateChurchId) throw new ApiError(409, "Le code n'a pas encore été accepté");
  const capabilities = input.capabilities ? await checkCapabilities(input.capabilities) : undefined;
  const memberIds = input.people ? await checkPeople(row.delegateChurchId, input.people) : undefined;

  await prisma.$transaction(async (tx) => {
    const updated = await tx.financeDelegation.updateMany({
      where: { id, status: "ACTIVE" },
      data: { ...(capabilities ? { capabilities } : {}), ...(input.people ? { allAccountants: input.people.allAccountants } : {}) },
    });
    if (updated.count !== 1) throw new ApiError(404, "Délégation introuvable");
    if (memberIds) {
      await tx.financeDelegationMember.deleteMany({ where: { delegationId: id, userId: { notIn: memberIds } } });
      await tx.financeDelegationMember.createMany({
        data: memberIds.map((m) => ({ delegationId: id, userId: m, addedById: userId })),
        skipDuplicates: true,
      });
    }
  });

  const ids = { id, ownerChurchId: row.ownerChurchId, delegateChurchId: row.delegateChurchId };
  await record(userId, "UPDATE", {
    ...ids,
    event: "updated",
    details: {
      ...(capabilities ? { before: storedCapabilities(row.capabilities), after: capabilities } : {}),
      ...(input.people
        ? { peopleBefore: { allAccountants: row.allAccountants, memberIds: row.members.map((m) => m.userId) }, peopleAfter: { allAccountants: input.people.allAccountants, memberIds } }
        : {}),
    },
  });
  const [owner, delegate] = await Promise.all([churchName(ids.ownerChurchId), churchName(ids.delegateChurchId)]);
  const parts = [
    ...(capabilities ? [`droits : ${await labelsOf(capabilities)}`] : []),
    ...(input.people ? ["les personnes qui tiennent ces comptes ont changé"] : []),
  ];
  const before = new Set(row.members.map((m) => m.userId));
  await announce(ids, {
    title: "Pilotage financier modifié",
    message: `Comptes de ${owner} tenus par ${delegate} — ${parts.join(" ; ")}.`,
    alsoIds: memberIds?.filter((m) => !before.has(m)),
  });
}

/** Fin immédiate : la requête suivante d'une personne désignée est refusée. Les écritures restent. */
export async function revokeDelegation(id: string, userId: string, now = new Date()) {
  const row = await loadLiveDelegation(id);
  const done = await prisma.financeDelegation.updateMany({
    where: { id, status: { not: "REVOKED" } },
    data: { status: "REVOKED", liveKey: null, codeHash: null, revokedAt: now, revokedById: userId },
  });
  if (done.count !== 1) throw new ApiError(404, "Délégation introuvable");
  const ids = { id, ownerChurchId: row.ownerChurchId, delegateChurchId: row.delegateChurchId };
  await record(userId, "DELETE", { ...ids, event: row.status === "PENDING" ? "code_cancelled" : "revoked" });
  const owner = await churchName(row.ownerChurchId);
  if (!row.delegateChurchId) {
    await announce(ids, { title: "Pilotage financier : code annulé", message: `Le code créé pour les comptes de ${owner} n'est plus valable.` });
    return;
  }
  const [delegate, alsoIds] = await Promise.all([
    churchName(row.delegateChurchId),
    designatedIds(row.delegateChurchId, { allAccountants: row.allAccountants, memberIds: row.members.map((m) => m.userId) }),
  ]);
  await announce(ids, {
    title: "Pilotage financier terminé",
    message: `${delegate} ne tient plus les comptes de ${owner}. Tout ce qui a été saisi reste dans ${owner}.`,
    alsoIds,
  });
}
