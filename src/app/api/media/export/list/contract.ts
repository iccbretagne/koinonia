import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const exportListSchema = z.object({
  cursor: z.string().min(1).max(200).optional(),
});

export const contract = defineContract({
  POST: {
    summary: "Photos validées d'un événement, pour le script d'export",
    description:
      "Route du script d'export (spec 096, ADR-0035). En-tête `Authorization: Bearer kme_…` obligatoire (jamais dans l'adresse) : 401 s'il manque, si le ticket est inconnu ou d'un autre sens (`kmi_…`) ; 403 si le ticket est révoqué, expiré, ou si l'auteur n'a plus accès à la galerie médias dans l'église de l'événement (assistant coupé, connexion révoquée compris) ; 429 au-delà du débit (par IP et par ticket). Rend une page de 200 photos `APPROVED` de l'événement du ticket, triées par date d'envoi puis identifiant. `filename` est le nom proposé (extension `.jpg`, l'original stocké étant un JPEG ré-encodé) et `size` la taille déclarée à l'envoi (indicative : la taille exacte est rendue par `sign`). Curseur illisible : 400.",
    access: "public",
    accessNote: "ticket d'export `kme_…` en en-tête ; droits de l'auteur réévalués à chaque appel",
    body: exportListSchema,
    response: "`{ photos: [{ photoId, filename, size }], nextCursor?, total }`",
  },
});
