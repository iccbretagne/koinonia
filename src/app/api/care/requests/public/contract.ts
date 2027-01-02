import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { CARE_AGE_RANGES } from "@/modules/care/schemas";
import { requiredPhoneSchema } from "@/modules/core/schemas";

export const AGE_RANGES = CARE_AGE_RANGES;

export const DURATIONS = ["Moins de 1 an", "1 à 2 ans", "2 à 3 ans", "3 à 5 ans", "+ 5 ans"] as const;

export const MOTIFS = ["Renseignements", "Démarches administratives", "Vie familiale", "Croissance spirituelle", "Oppressions", "Maladie", "Service", "Études"] as const;

export const submitSchema = z.object({
  churchSlug: z.string().min(1).max(100),
  lastName: z.string().min(1, "Le nom est requis").max(100),
  firstName: z.string().min(1, "Le prénom est requis").max(100),
  gender: z.enum(["Homme", "Femme"], { error: "Veuillez sélectionner votre sexe" }),
  phone: requiredPhoneSchema(40),
  email: z.email("Email invalide").max(254),
  ageRange: z.enum(AGE_RANGES, { error: "Veuillez sélectionner votre tranche d'âge" }),
  membershipDuration: z.enum(DURATIONS, { error: "Veuillez sélectionner votre ancienneté à l'église" }),
  isStar: z.enum(["Oui", "Non"], { error: "Veuillez répondre à cette question" }),
  department: z.string().max(200).nullable().optional(),
  motifs: z.array(z.enum(MOTIFS)).min(1, "Veuillez sélectionner au moins un motif").max(MOTIFS.length),
  details: z.string().trim().max(2000, "2000 caractères maximum").optional(),
  turnstileToken: z.string().min(1, "Vérification anti-robots manquante").max(4096),
});

export const contract = defineContract({
  POST: {
    summary: "Demande de rendez-vous pastoral par le formulaire public",
    description: "Protégée par Turnstile (400 si la vérification échoue) et limitée à 3 envois par minute et par IP. Église désignée par son adresse publique (404 si inconnue).",
    access: "public",
    body: submitSchema,
    status: 201,
    response: "`{ id }`",
  },
});
