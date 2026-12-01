import type { Session } from "next-auth";
import type { ZodType } from "zod";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { rateLimit, getClientIp } from "@/lib/rate-limit";
import { buildSessionForUser } from "@/lib/auth";
import { isMcpEnabled } from "@/modules/mcp";

/**
 * Socle commun des routes à jeton délégué hors session (ADR-0035) : import `kmi_` (spec 095)
 * et export `kme_` (spec 096). Ordre des contrôles :
 *  1. débit par IP, avant toute requête en base ;
 *  2. en-tête `Authorization: Bearer <préfixe>_…` bien formé (jamais de jeton dans l'adresse) ;
 *  3. corps validé (Zod) ;
 *  4. ticket trouvé par empreinte, dans la table de son sens (401 sinon) ;
 *  5. débit par ticket ;
 *  6. ni révoqué ni expiré (403) ;
 *  7. droits de l'auteur réévalués dans l'église de l'événement (session reconstruite, `rights`),
 *     assistant actif pour l'église, connexion émettrice non révoquée (403) ;
 *  8. `touch` (`lastUsedAt`).
 * Le jeton n'est jamais journalisé ni renvoyé.
 */

export interface DelegatedTicket {
  id: string;
  churchId: string;
  createdById: string;
  mcpGrantId: string | null;
  revokedAt: Date | null;
  expiresAt: Date;
}

export type TicketClosure = "REVOKED" | "EXPIRED" | null;

export const TICKET_RATE_IP = { windowMs: 60_000, max: 1200 };
export const TICKET_RATE_TICKET = { windowMs: 60_000, max: 600 };

const TOO_MANY = "Trop de requêtes, réessayez dans une minute";
const STATE_MESSAGE = { REVOKED: "Ticket révoqué", EXPIRED: "Ticket expiré" } as const;

/** Révoqué > expiré ; l'épuisement est jugé par la route (une reprise reste possible). */
export function ticketClosure(ticket: Pick<DelegatedTicket, "revokedAt" | "expiresAt">, now: Date): TicketClosure {
  if (ticket.revokedAt) return "REVOKED";
  if (ticket.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return null;
}

export interface AuthorizeOptions<T, K extends DelegatedTicket> {
  request: Request;
  schema: ZodType<T>;
  /** Bearer attendu, jeton en premier groupe : `^Bearer (kmi_[A-Za-z0-9_-]{43})$`. */
  pattern: RegExp;
  ratePrefix: "media-import" | "media-export";
  /** Ticket inconnu ou mauvais sens (401). */
  invalidMessage: string;
  /** Droits de l'auteur retirés (403). */
  rightsWithdrawnMessage: string;
  find: (token: string) => Promise<K | null>;
  isClosed?: (ticket: K, now: Date) => TicketClosure;
  rights: (session: Session, churchId: string) => Promise<boolean>;
  touch: (ticketId: string, now: Date) => Promise<void>;
}

export async function authorizeDelegatedTicket<T, K extends DelegatedTicket>(
  options: AuthorizeOptions<T, K>
): Promise<{ ticket: K; body: T }> {
  const { request, ratePrefix } = options;
  if (!rateLimit(`${ratePrefix}:ip:${getClientIp(request)}`, TICKET_RATE_IP).success) {
    throw new ApiError(429, TOO_MANY);
  }

  const match = options.pattern.exec(request.headers.get("authorization") ?? "");
  if (!match) throw new ApiError(401, options.invalidMessage);
  const token = match[1];

  const body = options.schema.parse(await request.json());

  const ticket = await options.find(token);
  if (!ticket) throw new ApiError(401, options.invalidMessage);

  if (!rateLimit(`${ratePrefix}:ticket:${ticket.id}`, TICKET_RATE_TICKET).success) {
    throw new ApiError(429, TOO_MANY);
  }

  const now = new Date();
  const closed = (options.isClosed ?? ticketClosure)(ticket, now);
  if (closed) throw new ApiError(403, STATE_MESSAGE[closed]);

  if (!(await authorStillAllowed(ticket, options.rights))) {
    throw new ApiError(403, options.rightsWithdrawnMessage);
  }

  await options.touch(ticket.id, now);
  return { ticket, body };
}

/** Droits de l'auteur réévalués à chaque appel, dans l'église de l'événement (ADR-0035, règle 4). */
async function authorStillAllowed(
  ticket: DelegatedTicket,
  rights: (session: Session, churchId: string) => Promise<boolean>
): Promise<boolean> {
  const session = await buildSessionForUser(ticket.createdById);
  if (!session) return false;
  const [allowed, enabled] = await Promise.all([rights(session, ticket.churchId), isMcpEnabled(ticket.churchId)]);
  if (!allowed || !enabled) return false;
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
