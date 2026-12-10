import { defineContract } from "@/lib/openapi/contract";
import { servingFormActionSchema, servingFormDraftSchema, servingFormQuerySchema } from "@/modules/serving/schemas";

export { servingFormActionSchema, servingFormDraftSchema, servingFormQuerySchema };

const EDITORS = "Super Admin, `serving:manage` (Admin) ou responsable / adjoint d'un département de fonction Vie des STAR, dans l'église `churchId`";

export const contract = defineContract({
  GET: {
    summary: "Formulaire de candidature de l'église",
    description:
      "Spec 103. Version en ligne (`ref` « 0 » = formulaire par défaut, identique au formulaire d'origine, tant que l'église n'a rien mis en ligne), brouillon éventuel, révision attendue pour la prochaine écriture et droit d'écriture de l'appelant.",
    access: "session",
    accessNote: "Super Admin, `serving:manage` ou membre de l'équipe PVS (lecture), dans l'église `churchId`",
    query: servingFormQuerySchema,
    response: "`{ published: { ref, number, definition, publishedAt }, draft: { definition, updatedAt, updatedBy } | null, revision, canEdit }`",
  },
  PUT: {
    summary: "Enregistrement du brouillon du formulaire de candidature",
    description:
      "Spec 103. Le formulaire public ne change pas. Règles structurelles (400 nommant la question) : prénom, nom, date de naissance, téléphone, email et photo présents une fois, type fixe, prénom, nom, date de naissance et photo obligatoires ; conditions sur une question précédente à choix ou oui/non. 409 si `baseRevision` n'est plus la révision courante (modifié entre-temps). Journalisé (sans contenu).",
    access: "session",
    accessNote: EDITORS,
    body: servingFormDraftSchema,
    response: "`{ revision }`",
  },
  POST: {
    summary: "Mise en ligne ou abandon du brouillon du formulaire de candidature",
    description:
      "Spec 103. `publish` crée une version immuable (numéro suivant), qui s'applique aux candidatures suivantes ; la version précédente reste acceptée 24 h pour un candidat en cours. `discard` revient à la version en ligne. 409 sans brouillon ou si `baseRevision` est périmée. Journalisé.",
    access: "session",
    accessNote: EDITORS,
    body: servingFormActionSchema,
    response: "`publish` : `{ versionId, number, revision }` ; `discard` : `{ revision }`",
  },
});
