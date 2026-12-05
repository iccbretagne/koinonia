import { defineContract } from "@/lib/openapi/contract";
import { shareInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Partages du catalogue",
    description: "Églises invitées à qui la librairie ouvre son catalogue (actifs et retirés), et églises à qui le donner (ADR-0036).",
    access: "bookshop:manage",
    accessNote: "dans l'église courante, fournisseur",
    response: "`{ shares: [{ id, client, createdAt, revokedAt, createdBy }], churches: [{ id, name }] }`",
  },
  POST: {
    summary: "Partager le catalogue avec une église",
    description: "Octroi dirigé, journalisé ; redonné, il se réactive. Les Admins de l'église invitée sont prévenus. N'ouvre que la lecture du catalogue actif (disponibilité indicative) et la commande.",
    access: "bookshop:manage",
    accessNote: "dans l'église courante, fournisseur",
    body: shareInputSchema,
    status: 201,
    response: "`{ id }`",
  },
});
