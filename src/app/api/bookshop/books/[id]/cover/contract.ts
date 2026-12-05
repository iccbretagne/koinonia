import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";

const params = z.object({ id: z.string() });

export const contract = defineContract({
  GET: {
    summary: "Couverture d'un livre",
    description: "Image WebP servie par Koinonia, droits revérifiés, `Cache-Control: private`. 404 sans couverture.",
    access: "bookshop:view",
    accessNote: "ou équipe Librairie, dans l'église du livre",
    params,
    response: "Image WebP",
  },
  PUT: {
    summary: "Dépôt de la couverture d'un livre",
    description: "Multipart `file` (JPEG, PNG, WebP ou SVG, 8 Mo au plus, type vérifié sur le contenu) ou JSON `{ url }` d'une suggestion (https, réseau public seulement, sans redirection). Réencodée en WebP sans métadonnées. Journalisé.",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église du livre",
    params,
    body: { contentType: "multipart/form-data", description: "`file` (image) — ou JSON `{ url }`" },
    response: "`{ ok: true }`",
  },
  DELETE: {
    summary: "Retrait de la couverture d'un livre",
    access: "bookshop:manage",
    accessNote: "ou responsable / adjoint de l'équipe Librairie, dans l'église du livre",
    params,
    response: "`{ ok: true }`",
  },
});
