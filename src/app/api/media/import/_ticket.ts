import type { ZodType } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { buildSessionForUser, canMediaUpload, canMediaReview } from "@/lib/auth";
import { isMcpEnabled } from "@/modules/mcp";
import { findTicketByToken, ticketState, countTicketItems, touchImportTicket } from "@/modules/media";
import type { MediaImportTicket } from "@/generated/prisma/client";

/**
 * Contrôle commun des routes à ticket d'import (spec 095, ADR-0035). Ordre :
 *  1. débit par IP, avant toute requête en base ;
 *  2. en-tête `Authorization: Bearer kmi_…` bien formé (jamais de jeton dans l'adresse) ;
 *  3. corps validé (Zod) ;
 *  4. ticket trouvé par empreinte, puis débit par ticket ;
 *  5. ni révoqué ni expiré (l'épuisement est jugé à la réservation : une reprise reste possible) ;
 *  6. droits de l'auteur réévalués dans l'église de l'événement (session reconstruite, envoyer
 *     ET valider des photos), assistant actif pour l'église, connexion émettrice non révoquée ;
 *  7. `lastUsedAt` mis à jour.
 * Le jeton n'est jamais journalisé ni renvoyé.
 */

const BEARER = /^Bearer (kmi_[A-Za-z0-9_-]{43})$/;
export const IMPORT_RATE_IP = { windowMs: 60_000, max: 1200 };
export const IMPORT_RATE_TICKET = { windowMs: 60_000, max: 600 };

const INVALID = "Ticket d'import invalide";
export const RIGHTS_WITHDRAWN = "Droits retirés : ce ticket ne permet plus d'envoyer de photos";
const STATE_MESSAGE = {
  REVOKED: "Ticket révoqué",
  EXPIRED: "Ticket expiré",
} as const;

export async function authorizeImportTicket<T>(
  request: Request,
  schema: ZodType<T>
): Promise<{ ticket: MediaImportTicket; body: T }> {
  if (!rateLimit(`media-import:ip:${getClientIp(request)}`, IMPORT_RATE_IP).success) {
    throw new ApiError(429, "Trop de requêtes, réessayez dans une minute");
  }

  const match = BEARER.exec(request.headers.get("authorization") ?? "");
  if (!match) throw new ApiError(401, INVALID);
  const token = match[1];

  const body = schema.parse(await request.json());

  const ticket = await findTicketByToken(token);
  if (!ticket) throw new ApiError(401, INVALID);

  if (!rateLimit(`media-import:ticket:${ticket.id}`, IMPORT_RATE_TICKET).success) {
    throw new ApiError(429, "Trop de requêtes, réessayez dans une minute");
  }

  const now = new Date();
  const counts = (await countTicketItems([ticket.id])).get(ticket.id)!;
  const state = ticketState(ticket, counts, now);
  if (state === "REVOKED" || state === "EXPIRED") throw new ApiError(403, STATE_MESSAGE[state]);

  if (!(await authorStillAllowed(ticket))) throw new ApiError(403, RIGHTS_WITHDRAWN);

  await touchImportTicket(ticket.id, now);
  return { ticket, body };
}

/** Droits de l'auteur réévalués à chaque appel, dans l'église de l'événement (ADR-0035, règle 4). */
async function authorStillAllowed(ticket: MediaImportTicket): Promise<boolean> {
  const session = await buildSessionForUser(ticket.createdById);
  if (!session) return false;
  const [upload, review, enabled] = await Promise.all([
    canMediaUpload(session, ticket.churchId, "PHOTOS"),
    canMediaReview(session, ticket.churchId, "PHOTOS"),
    isMcpEnabled(ticket.churchId),
  ]);
  if (!upload || !review || !enabled) return false;
  if (ticket.mcpGrantId) {
    const grant = await prisma.mcpGrant.findUnique({
      where: { id: ticket.mcpGrantId },
      select: { revokedAt: true, userId: true, churchId: true },
    });
    if (!grant || grant.revokedAt || grant.userId !== ticket.createdById || grant.churchId !== ticket.churchId) {
      return false;
    }
  }
  return true;
}
