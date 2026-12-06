import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const approveSchema = z.object({ token: z.string().min(20).max(100) });

export const contract = defineContract({
  POST: {
    summary: "Confirmer la connexion rapide depuis le téléphone",
    description:
      "Le vendeur, connecté sur son téléphone, confirme le code lu sur l'ordinateur de la caisse : l'ordinateur ouvrira une session à son nom. Code inconnu : 404 ; expiré ou déjà servi : 409.",
    access: "bookshop:sell",
    accessNote: "dans l'église du code (équipe librairie comprise)",
    body: approveSchema,
    response: "`{ ok: true }`",
  },
});
