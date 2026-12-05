import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Catalogue partagé d'une librairie",
    description: "Livres actifs du fournisseur, prix, packs et disponibilité **indicative** (`available`, `low`, `on_order`, seuil unique du fournisseur) — jamais de quantité, d'origine, de vente ni de trésorerie. Sans partage actif : 404.",
    access: "bookshop:order",
    accessNote: "dans l'église courante, invitée, et partage actif",
    params: z.object({ supplierId: z.string() }),
    response: "`{ supplier, books: [{ id, title, author, price, isPack, packItems, hasCover, availability }] }`",
  },
});
