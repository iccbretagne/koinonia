import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Couverture d'un livre du catalogue partagé",
    description: "Image WebP d'un livre actif du fournisseur ; partage actif seulement, sinon 404.",
    access: "bookshop:order",
    accessNote: "dans l'église courante, invitée, et partage actif",
    params: z.object({ supplierId: z.string(), bookId: z.string() }),
    response: "Image `image/webp`",
  },
});
