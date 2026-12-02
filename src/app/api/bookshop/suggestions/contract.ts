import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Catégories et éditeurs déjà saisis dans le catalogue",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    response: "`{ categories, publishers }`",
  },
});
