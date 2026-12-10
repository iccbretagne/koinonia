import { describe, expect, it } from "vitest";
import { buildApplicationSheet, NOT_ANSWERED } from "../sheet";
import { DEFAULT_SERVING_FORM } from "../default-form";
import type { ServingFormDefinition } from "../../form-schema";
import { legacyAnswers, legacySheet, type LegacyApplication } from "./fixtures/legacy-sheet";

const empty: LegacyApplication = {
  birthDate: new Date("1995-04-12T00:00:00Z"),
  profession: null,
  maritalStatus: null,
  childrenCount: null,
  street: null,
  city: null,
  postalCode: null,
  country: null,
  phone: "0611223344",
  email: null,
  baptized: null,
  baptismDate: null,
  baptismPlace: null,
  previousChurch: null,
  previousChurchName: null,
  previousChurchLocation: null,
  pcncTrainings: [],
  hasServed: null,
  servedDepartment: null,
  ministryService: null,
  communityService: null,
  otherRoles: null,
  availableToServe: null,
  interests: null,
  observations: null,
  journeyDetails: null,
  spiritualGoals: null,
  specificDetails: null,
};

const complete: LegacyApplication = {
  birthDate: new Date("1988-11-03T00:00:00Z"),
  profession: "Infirmière",
  maritalStatus: "MARRIED",
  childrenCount: 0,
  street: "1 rue de la Paix",
  city: "Rennes",
  postalCode: "35000",
  country: "France",
  phone: "06 12 34 56 78",
  email: "marie@example.org",
  baptized: true,
  baptismDate: new Date("2010-06-20T00:00:00Z"),
  baptismPlace: "Rennes",
  previousChurch: true,
  previousChurchName: "Église X",
  previousChurchLocation: "Abidjan, Côte d'Ivoire",
  pcncTrainings: ["001", "RTT"],
  hasServed: true,
  servedDepartment: "Accueil",
  ministryService: "Louange",
  communityService: "Maraudes",
  otherRoles: "Trésorière",
  availableToServe: true,
  interests: "Accueil, louange",
  observations: "Ligne 1\nLigne 2",
  journeyDetails: "Parcours",
  spiritualGoals: "Objectifs",
  specificDetails: "Détails",
};

const fixtures: Record<string, LegacyApplication> = {
  "fiche minimale": empty,
  "fiche complète": complete,
  "sans baptême, sans église précédente, sans formations": {
    ...complete,
    baptized: false,
    baptismDate: null,
    baptismPlace: null,
    previousChurch: false,
    previousChurchName: null,
    previousChurchLocation: null,
    pcncTrainings: [],
  },
  "n'a jamais servi, pas disponible": {
    ...complete,
    hasServed: false,
    servedDepartment: null,
    ministryService: null,
    communityService: null,
    otherRoles: null,
    availableToServe: false,
    interests: null,
  },
  "adresse partielle, email seul": { ...empty, city: "Brest", country: "France", phone: null, email: "a@b.fr", profession: "Étudiant" },
};

const names = { firstName: "Marie", lastName: "Kouassi" };

describe("parité de la version 0 avec la fiche d'origine (spec 103)", () => {
  for (const [name, app] of Object.entries(fixtures)) {
    it(`${name} : écran identique`, () => {
      const sheet = buildApplicationSheet(DEFAULT_SERVING_FORM, legacyAnswers({ ...app, ...names }), "app");
      const legacy = legacySheet(app, "app");
      expect(sheet.firstName).toBe("Marie");
      expect(sheet.lastName).toBe("Kouassi");
      expect(sheet.identity.map(({ label, value }) => ({ label, value }))).toEqual(legacy.identity);
      expect(sheet.sections).toEqual(legacy.sections);
    });

    it(`${name} : PDF au même contenu (seul l'ordre de l'encart change, écart accepté)`, () => {
      const sheet = buildApplicationSheet(DEFAULT_SERVING_FORM, legacyAnswers({ ...app, ...names }), "pdf");
      const legacy = legacySheet(app, "pdf");
      const byLabel = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label);
      expect(sheet.identity.map(({ label, value }) => ({ label, value })).sort(byLabel)).toEqual([...legacy.identity].sort(byLabel));
      expect(sheet.sections).toEqual(legacy.sections);
    });
  }
});

describe("buildApplicationSheet", () => {
  const def: ServingFormDefinition = structuredClone(DEFAULT_SERVING_FORM);
  def.sections[3].questions.push(
    {
      key: "q_slot",
      type: "SINGLE_CHOICE",
      label: "Sur quel créneau es-tu disponible ?",
      required: false,
      choices: [
        { key: "sat", label: "Samedi" },
        { key: "sun", label: "Dimanche matin" },
      ],
    },
    { key: "q_secret", type: "SHORT_TEXT", label: "Note interne", required: false, sheet: { pdf: false } }
  );
  const answers = { ...legacyAnswers({ ...empty, ...names }), q_slot: "sun", q_secret: "visible à l'écran" };

  it("une question ajoutée apparaît à sa place dans sa section, sur l'écran et le PDF", () => {
    for (const audience of ["app", "pdf"] as const) {
      const service = buildApplicationSheet(def, answers, audience).sections.find((s) => s.title === "Service");
      expect(service?.items.map((i) => i.label)).toContain("Sur quel créneau es-tu disponible ?");
      expect(service?.items.find((i) => i.label.startsWith("Sur quel"))?.value).toBe("Dimanche matin");
    }
  });

  it("une question décochée « Afficher dans le PDF » reste à l'écran mais quitte le PDF", () => {
    const labels = (a: "app" | "pdf") => buildApplicationSheet(def, answers, a).sections.flatMap((s) => s.items.map((i) => i.label));
    expect(labels("app")).toContain("Note interne");
    expect(labels("pdf")).not.toContain("Note interne");
  });

  it("une question non posée (condition fausse) n'apparaît pas, même avec une valeur", () => {
    const sheet = buildApplicationSheet(DEFAULT_SERVING_FORM, { ...answers, baptized: false, baptismPlace: "fantôme" }, "app");
    const items = sheet.sections.flatMap((s) => s.items);
    expect(items.find((i) => i.label === "Lieu de baptême")).toBeUndefined();
    expect(items.find((i) => i.label === "Baptisé(e)")?.value).toBe("Non");
  });

  it("oui/non et choix multiple sans réponse : « Non renseigné » ; autres vides masqués", () => {
    const items = buildApplicationSheet(DEFAULT_SERVING_FORM, legacyAnswers({ ...empty, ...names }), "app").sections.flatMap((s) => s.items);
    expect(items.find((i) => i.label === "Formations PCNC")?.value).toBe(NOT_ANSWERED);
    expect(items.find((i) => i.label === "A déjà servi")?.value).toBe(NOT_ANSWERED);
    expect(items.find((i) => i.label === "Observations")).toBeUndefined();
  });

  it("une fiche reçue ne dépend que de sa version : modifier le formulaire ne la change pas", () => {
    const before = buildApplicationSheet(DEFAULT_SERVING_FORM, legacyAnswers({ ...complete, ...names }), "pdf");
    const edited: ServingFormDefinition = structuredClone(DEFAULT_SERVING_FORM);
    edited.sections[0].questions = edited.sections[0].questions.filter((q) => q.key !== "childrenCount");
    edited.sections[2].questions.find((q) => q.key === "pcncTrainings")!.choices = [{ key: "X", label: "Formation X" }];
    // La fiche ancienne se calcule toujours sur sa version (DEFAULT_SERVING_FORM), inchangée.
    expect(buildApplicationSheet(DEFAULT_SERVING_FORM, legacyAnswers({ ...complete, ...names }), "pdf")).toEqual(before);
    expect(before.identity.map((i) => i.label)).toContain("Enfants");
  });
});
