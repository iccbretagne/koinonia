import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { refundInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  POST: {
    summary: "Avoir sur une vente",
    description: "Rend tout ou partie des lignes (au plus ce qui n'a pas déjà été rendu, 409), aux mêmes origines et parts que la vente ; remboursement par le moyen indiqué. Dans la session ouverte (409 sinon). Un responsable peut faire un avoir sur une vente d'une session passée ; l'équipe, seulement sur la session ouverte (403). Idempotent par `idempotencyKey`. Journalisé.",
    access: "bookshop:sell",
    accessNote: "ou équipe Librairie (session ouverte) ; `bookshop:manage` pour une session passée, dans l'église de la vente",
    params: z.object({ id: z.string() }),
    body: refundInputSchema,
    status: 201,
    response: "Avoir enregistré",
  },
});
