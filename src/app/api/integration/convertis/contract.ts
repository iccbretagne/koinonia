import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { AGE_RANGES } from "@/modules/integration/schemas";
import { requiredPhoneSchema } from "@/modules/core/schemas";

export const intakeSchema = z.union([
  z.object({ churchId: z.string().min(1), existingRequestId: z.string().min(1) }),
  z.object({
    churchId: z.string().min(1),
    firstName: z.string().trim().min(1).max(100),
    lastName: z.string().trim().min(1).max(100),
    phone: requiredPhoneSchema(30),
    address: z.string().trim().max(500).optional().or(z.literal("")),
    ageRange: z.enum(AGE_RANGES),
    /** La personne, présente, a accepté que ses informations servent à son suivi. */
    consent: z.literal(true, { error: "L'accord de la personne est nécessaire" }),
    /** Créer malgré une fiche au même téléphone (sinon 409 avec les fiches trouvées). */
    confirmDuplicate: z.boolean().optional(),
  }),
]);

export const contract = defineContract({
  POST: {
    summary: "Nouveau converti — saisie rapide par l'équipe MSDP",
    description:
      "Spec 100. Avec `existingRequestId` : ouvre la piste MSDP sur une fiche existante (409 si un suivi existe déjà). " +
      "Sinon : crée une fiche sans piste Intégration (nouveau converti déjà connu : appel au salut, pas de première venue, accord daté), son parcours et son suivi MSDP, dans une transaction. " +
      "Une fiche au même téléphone renvoie 409 avec les fiches trouvées, sauf `confirmDuplicate: true`. Journalisé.",
    access: "integration:manage",
    accessNote: "ou `care:qualify`, ou équipe MSDP de l'église ; sinon 404",
    body: intakeSchema,
    status: 201,
    response: "`{ requestId }`",
  },
});
