/**
 * Copie figée du calcul de la fiche AVANT la spec 103 (`pdf.tsx` et `ApplicationAnswers.tsx` de la
 * spec 077) : sert de référence aux tests de parité du formulaire par défaut. Ne pas modifier.
 */

export type LegacyApplication = {
  birthDate: Date;
  profession: string | null;
  maritalStatus: "SINGLE" | "MARRIED" | "DIVORCED" | "WIDOWED" | null;
  childrenCount: number | null;
  street: string | null;
  city: string | null;
  postalCode: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  baptized: boolean | null;
  baptismDate: Date | null;
  baptismPlace: string | null;
  previousChurch: boolean | null;
  previousChurchName: string | null;
  previousChurchLocation: string | null;
  pcncTrainings: readonly string[];
  hasServed: boolean | null;
  servedDepartment: string | null;
  ministryService: string | null;
  communityService: string | null;
  otherRoles: string | null;
  availableToServe: boolean | null;
  interests: string | null;
  observations: string | null;
  journeyDetails: string | null;
  spiritualGoals: string | null;
  specificDetails: string | null;
};

const MARITAL_STATUS_LABEL = {
  SINGLE: "Célibataire",
  MARRIED: "Marié(e)",
  DIVORCED: "Divorcé(e)",
  WIDOWED: "Veuf / Veuve",
} as const;

const NOT_ANSWERED = "Non renseigné";

function yesNoLabel(v: boolean | null): string {
  if (v === true) return "Oui";
  if (v === false) return "Non";
  return NOT_ANSWERED;
}

const day = (d: Date | null) => (d ? d.toLocaleDateString("fr-FR", { timeZone: "UTC" }) : null);

type Item = { label: string; value: string | null; full?: boolean };

export type LegacySheet = {
  identity: { label: string; value: string }[];
  sections: { title: string; items: { label: string; value: string; wide: boolean }[] }[];
};

/** Calcul d'origine ; `pdf` = ordre de l'encart du PDF (profession avant la date de naissance). */
export function legacySheet(app: LegacyApplication, target: "app" | "pdf"): LegacySheet {
  const address =
    [app.street, [app.postalCode, app.city].filter(Boolean).join(" "), app.country].filter(Boolean).join(", ") || null;
  const birth = { label: "Date de naissance", value: day(app.birthDate) };
  const profession = { label: "Profession", value: app.profession };
  const identity: Item[] = [
    ...(target === "pdf" ? [profession, birth] : [birth, profession]),
    { label: "Statut familial", value: app.maritalStatus ? MARITAL_STATUS_LABEL[app.maritalStatus] : null },
    { label: "Enfants", value: app.childrenCount === null ? null : String(app.childrenCount) },
  ];
  const sections: { title: string; items: Item[] }[] = [
    {
      title: "Coordonnées",
      items: [
        { label: "Adresse", value: address, full: true },
        { label: "Téléphone", value: app.phone },
        { label: "E-mail", value: app.email },
      ],
    },
    {
      title: "Parcours spirituel",
      items: [
        { label: "Baptisé(e)", value: yesNoLabel(app.baptized) },
        { label: "Date de baptême", value: day(app.baptismDate) },
        { label: "Lieu de baptême", value: app.baptismPlace },
        { label: "Église précédente", value: yesNoLabel(app.previousChurch) },
        { label: "Nom de l'église précédente", value: app.previousChurchName },
        { label: "Ville et pays de l'église", value: app.previousChurchLocation },
        { label: "Formations PCNC", value: app.pcncTrainings.join(", ") || NOT_ANSWERED, full: true },
      ],
    },
    {
      title: "Service",
      items: [
        { label: "A déjà servi", value: yesNoLabel(app.hasServed) },
        { label: "Département", value: app.servedDepartment },
        { label: "Service dans le ministère", value: app.ministryService, full: true },
        { label: "Service communautaire", value: app.communityService, full: true },
        { label: "Autres rôles", value: app.otherRoles, full: true },
        { label: "Disponible pour servir", value: yesNoLabel(app.availableToServe) },
        { label: "Domaines d'intérêt", value: app.interests },
        { label: "Observations", value: app.observations, full: true },
      ],
    },
    {
      title: "Pour mieux la connaître",
      items: [
        { label: "Informations sur le parcours", value: app.journeyDetails, full: true },
        { label: "Objectifs spirituels", value: app.spiritualGoals, full: true },
        { label: "Détails spécifiques", value: app.specificDetails, full: true },
      ],
    },
  ];
  return {
    identity: identity.filter((i): i is { label: string; value: string } => !!i.value),
    sections: sections
      .map((s) => ({
        title: s.title,
        items: s.items.filter((i) => i.value).map((i) => ({ label: i.label, value: i.value as string, wide: i.full === true })),
      }))
      .filter((s) => s.items.length > 0),
  };
}

/**
 * Réponses que la reprise SQL de la migration produit pour cette candidature (mêmes clés, valeurs
 * absentes omises). Le test de clés vérifie que le SQL emploie bien ces clés.
 */
export function legacyAnswers(app: LegacyApplication & { firstName: string; lastName: string }): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const set = (k: string, v: unknown) => {
    if (v !== null && v !== undefined && v !== "") out[k] = v;
  };
  const iso = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : null);
  set("firstName", app.firstName);
  set("lastName", app.lastName);
  set("birthDate", iso(app.birthDate));
  set("profession", app.profession);
  set("maritalStatus", app.maritalStatus);
  set("childrenCount", app.childrenCount);
  const address: Record<string, string> = {};
  for (const k of ["street", "postalCode", "city", "country"] as const) if (app[k]) address[k] = app[k] as string;
  if (Object.keys(address).length) out.address = address;
  set("phone", app.phone);
  set("email", app.email);
  set("baptized", app.baptized);
  set("baptismDate", iso(app.baptismDate));
  set("baptismPlace", app.baptismPlace);
  set("previousChurch", app.previousChurch);
  set("previousChurchName", app.previousChurchName);
  set("previousChurchLocation", app.previousChurchLocation);
  if (app.pcncTrainings.length) out.pcncTrainings = [...app.pcncTrainings];
  set("hasServed", app.hasServed);
  for (const k of [
    "servedDepartment",
    "ministryService",
    "communityService",
    "otherRoles",
  ] as const) set(k, app[k]);
  set("availableToServe", app.availableToServe);
  for (const k of ["interests", "observations", "journeyDetails", "spiritualGoals", "specificDetails"] as const) set(k, app[k]);
  return out;
}
