import { defineContract } from "@/lib/openapi/contract";
import { storefrontSettingsSchema } from "@/modules/bookshop/schemas";

export const contract = defineContract({
  GET: {
    summary: "Réglages de la librairie",
    description: "Vitrine publique (`/librairie/<église>`, coupée par défaut), son texte d'accueil, et le seuil « stock faible » montré aux églises invitées (lot 7).",
    access: "bookshop:manage",
    accessNote: "dans l'église courante (responsables de l'équipe librairie compris)",
    response: "`{ storefrontEnabled, storefrontIntro, lowStockThreshold }`",
  },
  PUT: {
    summary: "Modifier les réglages de la librairie",
    description: "Active ou coupe la vitrine publique ; journalisé.",
    access: "bookshop:manage",
    accessNote: "dans l'église courante",
    body: storefrontSettingsSchema,
    response: "`{ storefrontEnabled, storefrontIntro, lowStockThreshold }`",
  },
});
