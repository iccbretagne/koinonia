/**
 * Opérateurs de démo (docs/demo.md) : qui peut « Voir en tant que… » sur l'instance de démo.
 *
 * - Un Super Admin l'est d'office.
 * - Les autres comptes sont désignés par un Super Admin (`demo_operators`), avec une fin
 *   facultative pour un accès temporaire.
 * - Jamais un compte de démo (`demo.invalid`).
 *
 * N'a de sens que sur l'instance de démo : les appelants vérifient `isDemoLoginEnabled` avant.
 */
import { z } from "zod";
import { ApiError } from "./api-utils";
import { logAudit } from "./audit";
import { isDemoAccountEmail } from "./demo-mode";
import { parisDateTime } from "./paris-time";
import { prisma } from "./prisma";

export async function isDemoOperator(user: { email: string | null | undefined; isSuperAdmin: boolean }): Promise<boolean> {
  if (typeof user.email !== "string" || isDemoAccountEmail(user.email)) return false;
  if (user.isSuperAdmin) return true;
  const row = await prisma.demoOperator.findUnique({
    where: { email: user.email.toLowerCase() },
    select: { expiresAt: true },
  });
  return !!row && (row.expiresAt === null || row.expiresAt > new Date());
}

export function listDemoOperators() {
  return prisma.demoOperator.findMany({
    orderBy: { email: "asc" },
    select: { id: true, email: true, expiresAt: true, createdAt: true },
  });
}

export const grantDemoOperatorSchema = z.object({
  email: z.string().trim().toLowerCase().email().max(191),
  /** Jour de fin inclus (AAAA-MM-JJ), vide = sans fin. */
  until: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .or(z.literal("").transform(() => undefined)),
});

/** Désigne (ou prolonge) un opérateur. Réservé au Super Admin : vérifié par l'appelant. */
export async function grantDemoOperator(input: z.input<typeof grantDemoOperatorSchema>, byUserId: string) {
  const { email, until } = grantDemoOperatorSchema.parse(input);
  if (isDemoAccountEmail(email)) throw new ApiError(400, "Un compte de démo ne peut pas être opérateur.");
  // L'accès vaut jusqu'à la fin du jour choisi, à Paris.
  const expiresAt = until ? parisDateTime(until, "23:59") : null;
  if (expiresAt && expiresAt <= new Date()) throw new ApiError(400, "La date de fin est déjà passée.");
  const row = await prisma.demoOperator.upsert({
    where: { email },
    create: { email, expiresAt, createdById: byUserId },
    update: { expiresAt, createdById: byUserId },
    select: { id: true },
  });
  await logAudit({
    userId: byUserId,
    action: "CREATE",
    entityType: "DemoOperator",
    entityId: row.id,
    details: { email, expiresAt: expiresAt?.toISOString() ?? null },
  });
}

export async function revokeDemoOperator(id: string, byUserId: string) {
  const row = await prisma.demoOperator.findUnique({ where: { id }, select: { email: true } });
  if (!row) return;
  await prisma.demoOperator.delete({ where: { id } });
  // Les sessions de profil qu'il aurait ouvertes tombent d'elles-mêmes : chaque geste revérifie
  // l'accès de la session mise de côté.
  await logAudit({ userId: byUserId, action: "DELETE", entityType: "DemoOperator", entityId: id, details: { email: row.email } });
}
