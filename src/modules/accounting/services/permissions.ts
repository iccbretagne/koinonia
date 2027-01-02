import type { Session } from "next-auth";
import { delegatedCapabilities } from "@/lib/finance-access";

export interface AccountingPermissions {
  /** Permissions des rôles dans l'église, plus celles que la délégation ouvre. */
  permissions: ReadonlySet<string>;
  /**
   * Lecture de toute l'église au seul titre d'une délégation de consultation (spec 106) : ni
   * email du demandeur, ni pièce ouvrable, ni écriture.
   */
  delegatedReader: boolean;
}

/** Ce que chaque droit délégué ouvre ; `accounting:submit` n'en fait jamais partie. */
const DELEGATED: Record<string, readonly string[]> = {
  "accounting.read": ["accounting:view", "accounting:stats"],
  "accounting.manage": ["accounting:view", "accounting:stats", "accounting:manage"],
};

/**
 * Permissions comptables d'une personne dans une église : rôles de cette église et droits
 * délégués (spec 106, ADR-0040). Ni le Super Admin ni le profil pastoral n'y ajoutent rien :
 * chaque appelant garde la règle qu'il avait pour eux.
 */
export async function getAccountingPermissions(session: Session, churchId: string): Promise<AccountingPermissions> {
  const { rolePermissions } = await import("@/lib/registry");
  const local = new Set(
    session.user.churchRoles.filter((r) => r.churchId === churchId).flatMap((r) => rolePermissions[r.role] ?? [])
  );
  // La compta de l'église n'a rien à attendre d'une délégation.
  if (local.has("accounting:manage")) return { permissions: local, delegatedReader: false };
  const capabilities = await delegatedCapabilities(session, churchId);
  const permissions = new Set([...local, ...[...capabilities].flatMap((c) => DELEGATED[c] ?? [])]);
  return { permissions, delegatedReader: capabilities.has("accounting.read") && !permissions.has("accounting:manage") };
}
