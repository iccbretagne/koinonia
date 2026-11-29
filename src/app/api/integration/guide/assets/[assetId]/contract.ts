import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Image ou document PDF du guide",
    description:
      "Servi par Koinonia, jamais d'adresse signée : `Cache-Control: private, no-store`, `nosniff`, un PDF en `Content-Disposition: attachment`. Droit revérifié à chaque appel. Un lecteur n'obtient que les fichiers montrés par la version publiée (ni brouillon, ni chapitre masqué). 404 pour un fichier d'une autre église.",
    query: z.object({ w: z.coerce.number().int().optional().describe("Image : largeur voulue (variante la plus proche par le haut)") }),
    access: "session",
    accessNote: "Lecteurs et rédacteurs du guide de l'église courante ; sinon 404",
    response: "Image WebP ou document PDF",
    responseType: "application/octet-stream",
  },
  DELETE: {
    summary: "Suppression d'un fichier du guide",
    description: "409 si le brouillon ou la version publiée l'utilisent. Journalisé.",
    access: "session",
    accessNote: "Rédacteurs du guide de l'église courante ; un lecteur reçoit 403, les autres 404",
    response: "`{ deleted: true }`",
  },
});
