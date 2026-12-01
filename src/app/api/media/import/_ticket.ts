import type { ZodType } from "zod";
import { canMediaUpload, canMediaReview } from "@/lib/auth";
import { findTicketByToken, touchImportTicket } from "@/modules/media";
import type { MediaImportTicket } from "@/generated/prisma/client";
import { authorizeDelegatedTicket } from "../_tickets/authorize";

/**
 * Contrôle des routes à ticket d'import (spec 095, ADR-0035), sur le socle commun
 * `authorizeDelegatedTicket` (ordre des contrôles décrit là-bas). Droits de l'auteur : envoyer
 * ET valider des photos dans l'église de l'événement. Un jeton d'export `kme_…` est refusé (401).
 */

const BEARER = /^Bearer (kmi_[A-Za-z0-9_-]{43})$/;

export const RIGHTS_WITHDRAWN = "Droits retirés : ce ticket ne permet plus d'envoyer de photos";

export function authorizeImportTicket<T>(
  request: Request,
  schema: ZodType<T>
): Promise<{ ticket: MediaImportTicket; body: T }> {
  return authorizeDelegatedTicket({
    request,
    schema,
    pattern: BEARER,
    ratePrefix: "media-import",
    invalidMessage: "Ticket d'import invalide",
    rightsWithdrawnMessage: RIGHTS_WITHDRAWN,
    find: findTicketByToken,
    rights: async (session, churchId) => {
      const [upload, review] = await Promise.all([
        canMediaUpload(session, churchId, "PHOTOS"),
        canMediaReview(session, churchId, "PHOTOS"),
      ]);
      return upload && review;
    },
    touch: touchImportTicket,
  });
}
