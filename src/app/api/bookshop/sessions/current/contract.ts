import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Session de caisse ouverte",
    description: "Avec ses totaux et les espèces attendues en caisse ; `null` sans session ouverte.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église courante",
    response: "`{ session }`",
  },
});
