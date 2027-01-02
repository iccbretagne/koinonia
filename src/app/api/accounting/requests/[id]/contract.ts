import { z } from "zod";
import { defineContract } from "@/lib/openapi/contract";
import { shuttleFieldsSchema } from "../contract";

export const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action:       z.literal("process"),
    priority:     z.enum(["URGENT", "NORMAL"]),
    priorityNote: z.string().max(500).optional(),
  }),
  z.object({
    action:          z.literal("approve"),
    payments: z.array(z.object({
      amount:        z.number().positive(),
      scheduledDate: z.iso.datetime(),
      note:          z.string().max(500).optional(),
    })).min(1),
  }),
  z.object({
    action:          z.literal("reject"),
    rejectionReason: z.string().min(1),
  }),
  z.object({
    action: z.literal("cancel"),
  }),
  z.object({
    action:       z.literal("edit"),
    type:         z.enum(["EXPENSE_REPORT", "BUDGET_ADVANCE"]),
    label:        z.string().min(1).max(200),
    description:  z.string().nullable().optional(),
    amount:       z.number().positive(),
    departmentId: z.string().min(1).nullable(), // null = note de frais personnelle
    ...shuttleFieldsSchema,
  }),
  z.object({
    action: z.literal("claimJustification"),
  }),
  z.object({
    action: z.literal("requestPiece"),
    note:   z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("cancelPieceRequest"),
  }),
  z.object({
    action: z.literal("archive"),
  }),
  z.object({
    action: z.literal("unarchive"),
  }),
  z.object({
    action:     z.literal("recordDepositReturn"),
    amount:     z.number().min(0).max(100000),
    returnedAt: z.iso.date(),
    note:       z.string().trim().max(500).optional(),
  }),
  z.object({
    action: z.literal("cancelDepositReturn"),
  }),
]);

export const contract = defineContract({
  GET: {
    summary: "Détail d'une demande financière",
    access: "accounting:view",
    accessNote: "dans l'église courante ; périmètre du responsable, ou sa propre demande. Profil pastoral de l'église (spec 092) : toute l'église en lecture seule, sans email du demandeur ni clé des pièces (`readOnly: true`)",
    response: "Demande avec historique, pièces et paiements",
  },
  PATCH: {
    summary: "Action sur une demande financière",
    description: "Cycle SUBMITTED → PROCESSING → APPROVED/REJECTED. Approuver une demande récurrente crée l'occurrence suivante. Le demandeur est notifié à chaque étape. `edit` : le demandeur modifie type, intitulé, description, montant et département tant que la compta ne l'a pas prise en charge (400 sinon) ; un complément reste une note de frais dans la limite du dépassement, une occurrence de série garde un département. `claimJustification` (spec 078) réclame les justificatifs d'une demande entièrement versée avant la mise en service du suivi : relances comme après une remise, première échéance comptée à partir d'aujourd'hui ; 400 si la demande n'en attend pas ou en a déjà. `requestPiece` (spec 086) demande ou relance une pièce au demandeur (message facultatif, notification, journalisé) ; 400 si la demande est annulée ou rejetée ou si le demandeur n'est plus membre ; `cancelPieceRequest` retire la mention. `archive` / `unarchive` (spec 089) archivent à la main une demande validée, rejetée ou annulée (400 sinon) ou retirent cet archivage, journalisés ; une demande qui attend une action de la compta reste dans la file même archivée. `recordDepositReturn` note la restitution d'une caution versée par la Navette (montant rendu, date, note ; 400 si la demande n'est pas une caution validée), `cancelDepositReturn` l'efface ; journalisés. Tant qu'elle n'est pas notée, la caution reste « à rendre » dans la file de la compta. `edit` accepte aussi les précisions de la Navette.",
    access: "session",
    accessNote: "`cancel`, `edit` : le demandeur, demande `SUBMITTED` ; `process`, `approve`, `reject`, `claimJustification`, `requestPiece`, `cancelPieceRequest`, `archive`, `unarchive` : `accounting:manage`",
    body: patchSchema,
    response: "Demande mise à jour",
  },
});
