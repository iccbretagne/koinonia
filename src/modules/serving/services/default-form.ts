import type { ServingFormDefinition, ServingQuestion } from "../form-schema";

/**
 * Formulaire de candidature par défaut (spec 103, « version 0 ») : reproduction exacte du
 * formulaire, de la fiche et du PDF de la spec 077. Une église qui ne modifie rien l'utilise, et
 * toutes les candidatures reçues avant la spec 103 y sont rattachées (reprise de la migration
 * `…_103_candidatures_formulaire_parametrable`, mêmes clés).
 *
 * ⚠️ FIGÉ : modifier cette constante changerait les fiches déjà reçues. Le test
 * `default-form.test.ts` en verrouille l'empreinte. Une évolution passe par le constructeur de
 * chaque église, jamais par ce fichier.
 */

const yesNo = (key: string, label: string, sheetLabel: string): ServingQuestion => ({
  key,
  type: "YES_NO",
  label,
  required: false,
  sheet: { label: sheetLabel },
});

const text = (
  key: string,
  label: string,
  maxLength: number,
  extra: Partial<ServingQuestion> = {}
): ServingQuestion => ({
  key,
  type: maxLength > 300 ? "LONG_TEXT" : "SHORT_TEXT",
  label,
  required: false,
  ...extra,
  config: { maxLength, ...extra.config },
});

const when = (questionKey: string) => ({ condition: { questionKey, value: "true" } });

export const DEFAULT_SERVING_FORM: ServingFormDefinition = {
  sections: [
    {
      key: "identity",
      title: "Qui es-tu ?",
      questions: [
        {
          key: "photo",
          type: "PHOTO",
          label: "Photo d'identité",
          help: "Visage bien visible, fond neutre. JPEG, PNG, WebP ou HEIC, 8 Mo au plus.",
          required: true,
          role: "photo",
        },
        text("firstName", "Prénom", 100, { required: true, role: "firstName", half: true, config: { autoComplete: "given-name" } }),
        text("lastName", "Nom", 100, { required: true, role: "lastName", half: true, config: { autoComplete: "family-name" } }),
        {
          key: "birthDate",
          type: "DATE",
          label: "Date de naissance",
          required: true,
          role: "birthDate",
          config: { pastOnly: true, autoComplete: "bday" },
          sheet: { placement: "identity" },
        },
        text("profession", "Métier / profession (facultatif)", 150, { sheet: { label: "Profession", placement: "identity" } }),
        {
          key: "maritalStatus",
          type: "SINGLE_CHOICE",
          label: "Statut familial (facultatif)",
          required: false,
          choices: [
            { key: "SINGLE", label: "Célibataire" },
            { key: "MARRIED", label: "Marié(e)" },
            { key: "DIVORCED", label: "Divorcé(e)" },
            { key: "WIDOWED", label: "Veuf / Veuve" },
          ],
          sheet: { label: "Statut familial", placement: "identity" },
        },
        {
          key: "childrenCount",
          type: "NUMBER",
          label: "Nombre d'enfants (facultatif)",
          required: false,
          config: { min: 0, max: 30 },
          sheet: { label: "Enfants", placement: "identity" },
        },
      ],
    },
    {
      key: "contact",
      title: "Adresse et contact",
      sheetTitle: "Coordonnées",
      questions: [
        { key: "address", type: "ADDRESS", label: "Adresse", required: false, sheet: { wide: true } },
        {
          key: "phone",
          type: "PHONE",
          label: "Téléphone (facultatif)",
          required: false,
          role: "phone",
          config: { maxLength: 30, autoComplete: "tel", placeholder: "Ex : 06 12 34 56 78" },
          sheet: { label: "Téléphone" },
        },
        {
          key: "email",
          type: "EMAIL",
          label: "Adresse e-mail (facultatif)",
          required: false,
          role: "email",
          config: { maxLength: 200, autoComplete: "email", placeholder: "prenom@exemple.fr" },
          sheet: { label: "E-mail" },
        },
      ],
    },
    {
      key: "spiritual",
      title: "Parcours spirituel",
      questions: [
        yesNo("baptized", "Es-tu baptisé(e) ?", "Baptisé(e)"),
        { key: "baptismDate", type: "DATE", label: "Date de baptême", required: false, config: { pastOnly: true }, ...when("baptized") },
        text("baptismPlace", "Lieu de baptême", 200, when("baptized")),
        yesNo("previousChurch", "Avais-tu une église avant ?", "Église précédente"),
        text("previousChurchName", "Nom de l'église précédente", 200, when("previousChurch")),
        text("previousChurchLocation", "Ville et pays de l'église", 200, when("previousChurch")),
        {
          key: "pcncTrainings",
          type: "MULTIPLE_CHOICE",
          label: "Formations PCNC suivies",
          note: "églises ICC, facultatif",
          required: false,
          choices: ["001", "101", "201", "RTT", "ACB", "IEBI"].map((c) => ({ key: c, label: c })),
          sheet: { label: "Formations PCNC", wide: true },
        },
      ],
    },
    {
      key: "service",
      title: "Service",
      questions: [
        yesNo("hasServed", "As-tu déjà servi pour Dieu ?", "A déjà servi"),
        text("servedDepartment", "Dans quel département ?", 200, { ...when("hasServed"), sheet: { label: "Département" } }),
        text("ministryService", "Service dans le ministère", 300, {
          ...when("hasServed"),
          help: "Ex : enseignement, louange",
          sheet: { wide: true },
        }),
        text("communityService", "Service communautaire", 300, {
          ...when("hasServed"),
          help: "Ex : aide aux démunis, organisation d'événements",
          sheet: { wide: true },
        }),
        text("otherRoles", "Autres rôles spécifiques", 300, { ...when("hasServed"), sheet: { label: "Autres rôles", wide: true } }),
        yesNo("availableToServe", "Es-tu disponible pour servir dans l'église actuelle ?", "Disponible pour servir"),
        text("interests", "Départements ou domaines d'intérêt pour le service", 500, {
          ...when("availableToServe"),
          sheet: { label: "Domaines d'intérêt" },
        }),
        text("observations", "Observations", 2000, { sheet: { wide: true } }),
      ],
    },
    {
      key: "about",
      title: "Pour mieux te connaître",
      sheetTitle: "Pour mieux la connaître",
      questions: [
        text("journeyDetails", "Informations supplémentaires sur ton parcours spirituel", 2000, {
          sheet: { label: "Informations sur le parcours", wide: true },
        }),
        text("spiritualGoals", "Objectifs ou aspirations spirituelles", 2000, { sheet: { label: "Objectifs spirituels", wide: true } }),
        text("specificDetails", "Détails spécifiques", 2000, { sheet: { wide: true } }),
      ],
    },
  ],
  consent: {
    intro:
      "Ta fiche est lue d'abord par l'équipe Vie des STAR (PVS) de {eglise} et par l'administration de l'église. " +
      "Si tu es orienté(e) vers un ou plusieurs départements, leurs responsables et leur Ministre pourront aussi la consulter. " +
      "Si ta candidature n'est pas retenue ou n'est pas traitée, elle est effacée, photo comprise, au bout de {conservation}.",
  },
};

/** Numéro affiché de la version par défaut. */
export const DEFAULT_FORM_VERSION_NUMBER = 0;
