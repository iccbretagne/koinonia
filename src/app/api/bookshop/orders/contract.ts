import { defineContract } from "@/lib/openapi/contract";
import { orderInputSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Commandes de l'église",
    description: "Commandes passées par l'église courante à des librairies partagées (200 plus récentes), sachets nominatifs compris.",
    access: "bookshop:order",
    accessNote: "dans l'église courante, invitée",
    response: "`[{ id, status, supplier, books, unavailable, total, titles, bags: [{ fullName, phone, label, lines }] }]`",
  },
  POST: {
    summary: "Composer une commande (brouillon)",
    description: "Par sachet : nom complet, téléphone, livres. Partage actif et livres actifs du fournisseur exigés. Le nom complet et le téléphone ne sortent jamais de l'église invitée ; le fournisseur ne lit que « Prénom I. ». Journal sans nom.",
    access: "bookshop:order",
    accessNote: "dans l'église courante, invitée",
    body: orderInputSchema,
    status: 201,
    response: "La commande",
  },
});
