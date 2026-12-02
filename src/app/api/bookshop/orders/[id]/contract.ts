import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { orderClientActionSchema, orderUpdateSchema } from "@/modules/bookshop/schemas";

const params = z.object({ id: z.string() });
const access = "bookshop:order";
const accessNote = "dans l'église **invitée** de la commande (ADR-0036)";

export const contract = defineContract({
  GET: { summary: "Commande (côté invité)", description: "Sachets nominatifs compris.", access, accessNote, params, response: "La commande" },
  PUT: {
    summary: "Modifier un brouillon de commande",
    description: "Remplace les sachets ; brouillon seulement (sinon 409).",
    access,
    accessNote,
    params,
    body: orderUpdateSchema,
    response: "La commande",
  },
  PATCH: {
    summary: "Envoyer ou annuler une commande",
    description: "`send` : brouillon → Envoyée, partage actif exigé ; l'équipe du fournisseur est prévenue. `cancel` : tant que la commande n'est pas « Prête » (sinon 409).",
    access,
    accessNote,
    params,
    body: orderClientActionSchema,
    response: "La commande",
  },
});
