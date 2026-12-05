import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { orderSupplyActionSchema } from "@/modules/bookshop/schemas";

const params = z.object({ id: z.string() });
const access = "bookshop:manage";
const accessNote = "dans l'église **fournisseur** de la commande (ADR-0036)";

export const contract = defineContract({
  GET: {
    summary: "Commande (côté fournisseur)",
    description: "Quantités par titre et sachets au libellé « Prénom I. » ; jamais de nom complet ni de téléphone. Un brouillon répond 404.",
    access,
    accessNote,
    params,
    response: "La commande",
  },
  PATCH: {
    summary: "Traiter une commande reçue",
    description:
      "`receive` (Envoyée → Reçue), `prepare` (→ En préparation), `unavailable` (exemplaires indisponibles par ligne), `ready` (→ Prête, l'église invitée est prévenue), `deliver` (Prête → Remise : **une vente** dans l'église fournisseur, sans session ni règlement, l'église invitée en client — stock, sommes dues et statistiques comme toute vente), `settle` (Remise → Réglée : un règlement égal au total, selon le moyen). Transition interdite : 409.",
    access,
    accessNote,
    params,
    body: orderSupplyActionSchema,
    response: "La commande",
  },
});
