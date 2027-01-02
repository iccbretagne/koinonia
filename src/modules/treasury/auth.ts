import type { Session } from "next-auth";
import { requireAuth } from "@/lib/auth";
import { delegatedCapabilities } from "@/lib/finance-access";
import { forbiddenError } from "@/lib/forbidden";

/**
 * Accès à la trésorerie (spec 076) : Comptable, Admin, Super Admin, résolus par
 * `rolePermissions` dans l'église visée ; ou personne à qui cette église l'a confiée par
 * délégation (spec 107, ADR-0040). Aucun autre rôle, Secrétaire comprise. Un profil pastoral de
 * l'église **consulte** (lecture pastorale, décision du 2 janvier 2027) : ni saisie, ni export,
 * ni justificatif (`pastoralOnly`), comme pour les demandes comptables.
 */

/** Geste demandé : lire, saisir (et exporter), clôturer un mois. */
export type TreasuryLevel = "read" | "write" | "close";

async function hasPermission(session: Session, churchId: string, permission: string): Promise<boolean> {
  if (session.user.isSuperAdmin) return true;
  const roles = (session.user.churchRoles ?? []).filter((r) => r.churchId === churchId);
  if (roles.length === 0) return false;
  const { rolePermissions } = await import("@/lib/registry");
  return roles.some((r) => (rolePermissions[r.role] ?? []).includes(permission));
}

/** Ce que la personne peut faire ; `canReopen` ne vient que d'un rôle, jamais d'une délégation. */
async function treasuryRights(session: Session, churchId: string) {
  const canReopen = await hasPermission(session, churchId, "treasury:reopen");
  if (await hasPermission(session, churchId, "treasury:manage")) {
    return { canRead: true, canWrite: true, canClose: true, canReopen, pastoralOnly: false };
  }
  const delegated = await delegatedCapabilities(session, churchId);
  const delegatedRead = delegated.has("treasury.read");
  const pastoral = (session.user.pastoralChurchIds ?? []).includes(churchId);
  return {
    canRead: delegatedRead || pastoral,
    canWrite: delegated.has("treasury.write"),
    canClose: delegated.has("treasury.close"),
    canReopen,
    /** Lecture ouverte par le seul profil pastoral : pas de justificatif. */
    pastoralOnly: pastoral && !delegatedRead,
  };
}

/**
 * Accès à la trésorerie de `churchId`, sinon `FORBIDDEN`. Sans précision, le geste exigé est la
 * **saisie** : une route qui oublie son niveau refuse un lecteur, jamais l'inverse.
 */
export async function requireTreasuryAccess(churchId: string, level: TreasuryLevel = "write") {
  const session = await requireAuth();
  const rights = await treasuryRights(session, churchId);
  const allowed = { read: rights.canRead, write: rights.canWrite, close: rights.canClose }[level];
  if (!allowed) throw forbiddenError();
  return { session, ...rights };
}

/** `treasury:reopen` (Admin, Super Admin) dans `churchId`, sinon `FORBIDDEN`. Non délégable. */
export async function requireTreasuryReopen(churchId: string) {
  const session = await requireAuth();
  if (!(await hasPermission(session, churchId, "treasury:reopen"))) throw forbiddenError();
  return { session };
}

/** Entrée « Trésorerie » visible : module actif et lecture ouverte dans l'église. */
export async function isTreasuryVisible(session: Session, churchId: string | null | undefined): Promise<boolean> {
  if (!churchId) return false;
  const { registry } = await import("@/lib/registry");
  if (!registry.has("treasury")) return false;
  return (await treasuryRights(session, churchId)).canRead;
}
