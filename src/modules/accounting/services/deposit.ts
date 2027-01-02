import { ApiError } from "@/lib/api-utils";

/**
 * Restitution d'une caution versée par la Navette (décision du 2 janvier 2027) : la compta note
 * le montant rendu par le loueur et sa date ; tant que ce n'est pas fait, la caution reste « à
 * rendre » dans sa file. Journalisé, sans notification.
 */

async function db() {
  return (await import("@/lib/prisma")).prisma;
}

export interface DepositReturnInput {
  amount: number;
  /** Jour de la restitution, AAAA-MM-JJ. */
  returnedAt: string;
  note?: string;
}

export async function recordDepositReturn(requestId: string, input: DepositReturnInput, actor: { id: string; churchId: string }) {
  const prisma = await db();
  const existing = await prisma.financialRequest.findUnique({
    where: { id: requestId },
    select: { churchId: true, status: true, shuttleNature: true, amount: true },
  });
  if (existing?.churchId !== actor.churchId) throw new ApiError(404, "Demande introuvable");
  if (existing.shuttleNature !== "DEPOSIT" || existing.status !== "APPROVED") {
    throw new ApiError(400, "Seule une caution validée peut être notée comme rendue");
  }
  const returnedAt = new Date(`${input.returnedAt}T12:00:00Z`);
  if (Number.isNaN(returnedAt.getTime()) || returnedAt.getTime() > Date.now() + 86400000) {
    throw new ApiError(400, "Date de restitution invalide");
  }
  if (input.amount > Number(existing.amount)) {
    throw new ApiError(400, "Le montant rendu dépasse la caution versée");
  }
  const updated = await prisma.financialRequest.update({
    where: { id: requestId },
    data: {
      depositReturnedAt: returnedAt,
      depositReturnedAmount: input.amount,
      depositReturnedById: actor.id,
      depositReturnNote: input.note?.trim() || null,
    },
  });
  const { logAudit } = await import("@/lib/audit");
  await logAudit({
    userId: actor.id,
    churchId: actor.churchId,
    action: "UPDATE",
    entityType: "FinancialRequest",
    entityId: requestId,
    details: { action: "recordDepositReturn", amount: input.amount, returnedAt: input.returnedAt },
  });
  return updated;
}

export async function cancelDepositReturn(requestId: string, actor: { id: string; churchId: string }) {
  const prisma = await db();
  const existing = await prisma.financialRequest.findUnique({
    where: { id: requestId },
    select: { churchId: true, depositReturnedAt: true },
  });
  if (existing?.churchId !== actor.churchId) throw new ApiError(404, "Demande introuvable");
  if (!existing.depositReturnedAt) return prisma.financialRequest.findUniqueOrThrow({ where: { id: requestId } });
  const updated = await prisma.financialRequest.update({
    where: { id: requestId },
    data: { depositReturnedAt: null, depositReturnedAmount: null, depositReturnedById: null, depositReturnNote: null },
  });
  const { logAudit } = await import("@/lib/audit");
  await logAudit({
    userId: actor.id,
    churchId: actor.churchId,
    action: "UPDATE",
    entityType: "FinancialRequest",
    entityId: requestId,
    details: { action: "cancelDepositReturn" },
  });
  return updated;
}
