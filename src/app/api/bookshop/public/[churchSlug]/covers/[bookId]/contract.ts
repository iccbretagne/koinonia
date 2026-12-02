import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

export const contract = defineContract({
  GET: {
    summary: "Couverture d'un livre de la vitrine",
    description: "Image WebP, servie seulement si la vitrine de l'église est active et le livre actif (404 sinon).",
    access: "public",
    params: z.object({ churchSlug: z.string(), bookId: z.string() }),
    response: "Image `image/webp`",
  },
});
