import { AsyncLocalStorage } from "node:async_hooks";
import { Prisma } from "@/generated/prisma/client";
import { prisma } from "./prisma";
import { logger } from "./logger";

/** Détails ajoutés à toute entrée écrite pendant `fn` (ex. `{ via: "mcp" }`, spec 083). */
const auditContext = new AsyncLocalStorage<Record<string, unknown>>();

export function withAuditContext<T>(extra: Record<string, unknown>, fn: () => Promise<T>): Promise<T> {
  return auditContext.run({ ...auditContext.getStore(), ...extra }, fn);
}

interface AuditLogEntry {
  userId: string;
  churchId?: string;
  action: "CREATE" | "UPDATE" | "DELETE" | "EXPORT" | "VIEW";
  entityType: string;
  entityId: string;
  details?: Record<string, unknown>;
}

/** Écritures de la comptabilité, de la trésorerie et de la navette : les seules qu'une délégation permet. */
const FINANCE_ENTITY = /^(Financial|Treasury|Shuttle)/;

/**
 * Geste permis par un pilotage financier délégué (spec 107) : la délégation et l'église d'origine
 * sont ajoutées ici, une fois pour toutes les écritures. Une personne qui a aussi un rôle dans
 * l'église (`localRole`) n'est signalée que sur les écritures financières.
 */
async function delegatedDetails({ userId, churchId, entityType }: AuditLogEntry) {
  if (!churchId) return null;
  try {
    const { financeAuditOrigin } = await import("./finance-access");
    const origin = await financeAuditOrigin(userId, churchId);
    if (!origin) return null;
    const { localRole, ...details } = origin;
    if (!localRole) return { via: "delegation", ...details };
    return FINANCE_ENTITY.test(entityType) ? { via: "delegation", ...details, localRole } : null;
  } catch {
    return null;
  }
}

function withContext(details: Record<string, unknown> | undefined) {
  const extra = auditContext.getStore();
  const merged = extra ? { ...details, ...extra } : details;
  return merged ? (merged as Prisma.InputJsonValue) : Prisma.JsonNull;
}

export async function logAudit(entry: AuditLogEntry) {
  try {
    const delegated = await delegatedDetails(entry);
    await prisma.auditLog.create({
      data: {
        userId: entry.userId,
        churchId: entry.churchId || null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        details: withContext(delegated ? { ...entry.details, ...delegated } : entry.details),
      },
    });
  } catch {
    // Audit logging should never break the main flow
    logger.error("Failed to write audit log");
  }
}
