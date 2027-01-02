/**
 * Droits effectifs d'une personne sur les comptes d'une autre église (spec 107, ADR-0040).
 *
 * Un droit délégué n'existe que si **toutes** ces conditions sont vraies, relues en base à chaque
 * requête — jamais gardées dans la session :
 *   1. la délégation est active et contient ce droit, encore déclaré par un module actif ;
 *   2. la personne est nommée, ou l'équipe compta est désignée et elle y est Comptable ;
 *   3. elle tient, par un rôle dans l'église qui pilote, la permission exigée (`requires`).
 * La règle 3 lit les rôles, jamais d'autres droits délégués : une délégation ne se prolonge donc
 * pas d'église en église.
 */
import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { normalizeCapabilities } from "../schemas";

export interface SteeredChurch {
  delegationId: string;
  /** Église dont les comptes sont confiés. */
  churchId: string;
  churchName: string;
  /** Église au titre de laquelle la personne agit. */
  delegateChurchId: string;
  delegateChurchName: string;
  capabilities: ReadonlySet<string>;
}

export async function declaredCapabilities() {
  return (await import("@/lib/registry")).delegableCapabilities;
}

/** Tableau JSON lu sans confiance. */
export function storedCapabilities(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

/** Droits réellement ouverts à des rôles tenus dans l'église qui pilote. */
async function capabilitiesFor(stored: unknown, roles: readonly string[]): Promise<Set<string>> {
  const { rolePermissions } = await import("@/lib/registry");
  const declared = await declaredCapabilities();
  const held = new Set(roles.flatMap((r) => rolePermissions[r] ?? []));
  const granted = normalizeCapabilities(storedCapabilities(stored), declared);
  return new Set(declared.filter((c) => granted.includes(c.key) && held.has(c.requires)).map((c) => c.key));
}

/** Églises dont la personne tient les comptes par délégation, avec ses droits dans chacune. */
export async function listSteeredChurches(session: Session, ownerChurchId?: string): Promise<SteeredChurch[]> {
  const rolesByChurch = new Map<string, string[]>();
  for (const r of session.user.churchRoles ?? []) {
    rolesByChurch.set(r.churchId, [...(rolesByChurch.get(r.churchId) ?? []), r.role]);
  }
  if (rolesByChurch.size === 0 || !session.user.id) return [];

  const rows = await prisma.financeDelegation.findMany({
    where: {
      status: "ACTIVE",
      delegateChurchId: { in: [...rolesByChurch.keys()] },
      ...(ownerChurchId ? { ownerChurchId } : {}),
      OR: [{ allAccountants: true }, { members: { some: { userId: session.user.id } } }],
    },
    select: {
      id: true,
      ownerChurchId: true,
      delegateChurchId: true,
      capabilities: true,
      allAccountants: true,
      owner: { select: { name: true } },
      delegate: { select: { name: true } },
      members: { where: { userId: session.user.id }, select: { id: true } },
    },
    orderBy: { owner: { name: "asc" } },
  });

  const result: SteeredChurch[] = [];
  for (const row of rows) {
    const roles = rolesByChurch.get(row.delegateChurchId ?? "") ?? [];
    const designated = row.members.length > 0 || (row.allAccountants && roles.includes("ACCOUNTANT"));
    if (!designated || !row.delegateChurchId || row.delegateChurchId === row.ownerChurchId) continue;
    const capabilities = await capabilitiesFor(row.capabilities, roles);
    if (capabilities.size === 0) continue;
    result.push({
      delegationId: row.id,
      churchId: row.ownerChurchId,
      churchName: row.owner.name,
      delegateChurchId: row.delegateChurchId,
      delegateChurchName: row.delegate?.name ?? "",
      capabilities,
    });
  }
  return result;
}

/** Comptes qui exercent `capability` pour `ownerChurchId` : destinataires des notifications de la compta. */
export async function delegateUserIds(ownerChurchId: string, capability: string): Promise<string[]> {
  const delegation = await prisma.financeDelegation.findFirst({
    where: { ownerChurchId, status: "ACTIVE", delegateChurchId: { not: null } },
    select: { delegateChurchId: true, capabilities: true, allAccountants: true, members: { select: { userId: true } } },
  });
  if (!delegation?.delegateChurchId) return [];
  const named = new Set(delegation.members.map((m) => m.userId));
  const roles = await prisma.userChurchRole.findMany({
    where: { churchId: delegation.delegateChurchId },
    select: { userId: true, role: true },
  });
  const byUser = new Map<string, string[]>();
  for (const r of roles) byUser.set(r.userId, [...(byUser.get(r.userId) ?? []), r.role]);
  const ids: string[] = [];
  for (const [userId, held] of byUser) {
    if (!named.has(userId) && !(delegation.allAccountants && held.includes("ACCOUNTANT"))) continue;
    if ((await capabilitiesFor(delegation.capabilities, held)).has(capability)) ids.push(userId);
  }
  return ids;
}

/**
 * Délégation dont dispose l'auteur d'un geste fait dans `churchId`, pour le journal ; `null` si la
 * personne n'est pas désignée, ou traite déjà ces comptes par un rôle de l'église. `localRole` :
 * elle a aussi un autre rôle dans l'église (STAR, Ministre…), le geste peut donc en relever.
 */
export async function delegationOrigin(userId: string, churchId: string) {
  const delegation = await prisma.financeDelegation.findFirst({
    where: { ownerChurchId: churchId, status: "ACTIVE", delegateChurchId: { not: null } },
    select: { id: true, delegateChurchId: true, allAccountants: true, members: { where: { userId }, select: { id: true } } },
  });
  if (!delegation?.delegateChurchId) return null;
  const roles = await prisma.userChurchRole.findMany({
    where: { userId, churchId: { in: [churchId, delegation.delegateChurchId] } },
    select: { churchId: true, role: true },
  });
  const local = roles.filter((r) => r.churchId === churchId);
  const steering = roles.filter((r) => r.churchId !== churchId);
  const { rolePermissions } = await import("@/lib/registry");
  if (local.some((r) => rolePermissions[r.role]?.includes("accounting:manage"))) return null;
  const designated = delegation.members.length > 0 || (delegation.allAccountants && steering.some((r) => r.role === "ACCOUNTANT"));
  if (!designated || steering.length === 0) return null;
  return { delegationId: delegation.id, fromChurchId: delegation.delegateChurchId, localRole: local.length > 0 };
}
