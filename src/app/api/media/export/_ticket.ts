import type { ZodType } from "zod";
import { canMediaGallery } from "@/lib/auth";
import { findExportTicketByToken, touchExportTicket } from "@/modules/media";
import type { MediaExportTicket } from "@/generated/prisma/client";
import { authorizeDelegatedTicket } from "../_tickets/authorize";

/**
 * Contrôle des routes à ticket d'export (spec 096, ADR-0035), sur le socle commun
 * `authorizeDelegatedTicket`. Droits de l'auteur : accès à la galerie médias dans l'église de
 * l'événement (`canMediaGallery`). Un jeton d'import `kmi_…` est refusé (401).
 */

const BEARER = /^Bearer (kme_[A-Za-z0-9_-]{43})$/;

export const EXPORT_RIGHTS_WITHDRAWN = "Droits retirés : ce ticket ne permet plus de télécharger de photos";

export function authorizeExportTicket<T>(
  request: Request,
  schema: ZodType<T>
): Promise<{ ticket: MediaExportTicket; body: T }> {
  return authorizeDelegatedTicket({
    request,
    schema,
    pattern: BEARER,
    ratePrefix: "media-export",
    invalidMessage: "Ticket d'export invalide",
    rightsWithdrawnMessage: EXPORT_RIGHTS_WITHDRAWN,
    find: findExportTicketByToken,
    rights: canMediaGallery,
    touch: touchExportTicket,
  });
}
