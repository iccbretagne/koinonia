import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const exportSignSchema = z.object({
  photoId: z.string().min(1).max(64),
});

export const contract = defineContract({
  POST: {
    summary: "Adresse de téléchargement d'une photo exportée par ticket",
    description:
      "Suite de `POST /api/media/export/list`, mêmes contrôles du ticket et des droits de l'auteur. La photo doit appartenir à l'événement du ticket et être validée (`APPROVED`) **au moment de l'appel**, sinon 404 « Photo indisponible ». Le quota du ticket compte les photos distinctes servies : redemander une photo déjà servie (reprise, adresse expirée) ne consomme rien ; une nouvelle photo au-delà du plafond : 403 « Ticket épuisé ». Rend une adresse GET signée (5 min) vers l'original, sa taille exacte en octets (à vérifier après téléchargement) et le nom proposé (`.jpg`).",
    access: "public",
    accessNote: "ticket d'export `kme_…` en en-tête ; droits de l'auteur réévalués à chaque appel",
    body: exportSignSchema,
    response: "`{ url, size, filename }`",
  },
});
