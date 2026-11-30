import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const importSignSchema = z.object({
  filename: z.string().min(1).max(255),
  mimeType: z.string().max(100),
  size: z.number().int().positive(),
  sha256: z.string().regex(/^[A-Fa-f0-9]{64}$/, "Empreinte SHA-256 attendue (64 caractères hexadécimaux)"),
});

export const contract = defineContract({
  POST: {
    summary: "Adresse de dépôt d'une photo importée par ticket",
    description:
      "Route du script d'import (spec 095, ADR-0035). En-tête `Authorization: Bearer kmi_…` obligatoire (jamais dans l'adresse) : 401 s'il manque ou si le ticket est inconnu ; 403 si le ticket est révoqué, expiré, épuisé, ou si l'auteur n'a plus le droit d'envoyer et de valider des photos dans l'église de l'événement (assistant coupé, connexion révoquée compris) ; 429 au-delà du débit (par IP et par ticket). Vérifie le type (JPEG, PNG, WebP) et la taille annoncés (50 Mo au plus). Même empreinte déjà présente dans l'événement ou déjà traitée pour ce ticket : `DUPLICATE`, sans consommer le quota. Élément déjà reçu : nouvelle adresse (reprise). Sinon une place est prise sur le quota et une adresse PUT signée (5 min) vers la quarantaine est rendue.",
    access: "public",
    accessNote: "ticket d'import `kmi_…` en en-tête ; droits de l'auteur réévalués à chaque appel",
    body: importSignSchema,
    response: "`{ status: \"UPLOAD\", itemId, url, headers }` ou `{ status: \"DUPLICATE\" }`",
  },
});
