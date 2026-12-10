import { describe, expect, it } from "vitest";
import { DEFAULT_SERVING_FORM } from "../services/default-form";
import {
  definitionErrors,
  mergeAnswersOnChange,
  publicApplicationSchema,
  servingFormDefinitionSchema,
  type ServingFormDefinition,
} from "../schemas";

const clone = (): ServingFormDefinition => structuredClone(DEFAULT_SERVING_FORM);
const find = (def: ServingFormDefinition, key: string) => def.sections.flatMap((s) => s.questions).find((q) => q.key === key)!;

describe("definitionErrors (spec 103)", () => {
  it("une question d'identité ne peut pas être supprimée", () => {
    const def = clone();
    def.sections[1].questions = def.sections[1].questions.filter((q) => q.key !== "email");
    expect(definitionErrors(def).join()).toMatch(/Email » manquante/);
  });

  it("prénom, nom, date de naissance et photo restent obligatoires ; téléphone et email peuvent l'être", () => {
    const def = clone();
    find(def, "firstName").required = false;
    expect(definitionErrors(def).join()).toMatch(/Prénom » : cette question reste obligatoire/);
    const ok = clone();
    find(ok, "phone").required = true;
    find(ok, "firstName").label = "Ton prénom";
    expect(definitionErrors(ok)).toEqual([]);
  });

  it("le type d'une question d'identité ne change pas", () => {
    const def = clone();
    find(def, "phone").type = "SHORT_TEXT";
    expect(definitionErrors(def).join()).toMatch(/type de cette question ne peut pas changer/);
  });

  it("une condition porte sur une question précédente, à choix ou oui/non, avec une valeur existante", () => {
    const def = clone();
    find(def, "baptismPlace").condition = { questionKey: "hasServed", value: "true" };
    expect(definitionErrors(def).join()).toMatch(/question précédente/);
    const def2 = clone();
    find(def2, "baptismPlace").condition = { questionKey: "profession", value: "x" };
    expect(definitionErrors(def2).join()).toMatch(/choix ou un oui\/non/);
    const def3 = clone();
    find(def3, "interests").condition = { questionKey: "maritalStatus", value: "INCONNU" };
    expect(definitionErrors(def3).join()).toMatch(/valeur de condition inconnue/);
  });

  it("clés en double, photo hors de son rôle, choix manquants", () => {
    const def = clone();
    def.sections[4].questions.push({ ...find(def, "observations") });
    def.sections[4].questions.push({ key: "q2", type: "PHOTO", label: "Autre photo", required: false });
    def.sections[4].questions.push({ key: "q3", type: "MULTIPLE_CHOICE", label: "Créneaux", required: false, choices: [] });
    const errors = definitionErrors(def).join(" | ");
    expect(errors).toMatch(/clé en double/);
    expect(errors).toMatch(/réservée à la photo/);
    expect(errors).toMatch(/au moins un choix/);
  });

  it("une église hors ICC peut retirer les formations", () => {
    const def = clone();
    def.sections[2].questions = def.sections[2].questions.filter((q) => q.key !== "pcncTrainings");
    expect(definitionErrors(def)).toEqual([]);
  });

  it("le schéma refuse un type inconnu ou un champ en trop", () => {
    const def = clone() as unknown as { sections: { questions: Record<string, unknown>[] }[] };
    def.sections[0].questions[1].extra = true;
    expect(servingFormDefinitionSchema.safeParse(def).success).toBe(false);
  });
});

describe("publicApplicationSchema", () => {
  it("lit les réponses en JSON et exige le consentement", () => {
    const ok = publicApplicationSchema.parse({ formVersion: "0", answers: '{"firstName":"A"}', consent: "true" });
    expect(ok.answers).toEqual({ firstName: "A" });
    expect(publicApplicationSchema.safeParse({ formVersion: "0", answers: "{}", consent: "" }).success).toBe(false);
    expect(publicApplicationSchema.safeParse({ formVersion: "0", answers: "[1]", consent: "true" }).success).toBe(false);
    expect(publicApplicationSchema.safeParse({ formVersion: "0", answers: "pas du json", consent: "true" }).success).toBe(false);
  });
});

describe("mergeAnswersOnChange", () => {
  it("garde les réponses encore valables quand le formulaire change", () => {
    const next = clone();
    next.sections[0].questions = next.sections[0].questions.filter((q) => q.key !== "childrenCount");
    find(next, "pcncTrainings").choices = [{ key: "101", label: "101" }];
    find(next, "profession").type = "LONG_TEXT";
    const kept = mergeAnswersOnChange(DEFAULT_SERVING_FORM, next, {
      firstName: "Marie",
      childrenCount: "2",
      pcncTrainings: ["001", "101"],
      profession: "Infirmière",
      maritalStatus: "MARRIED",
    });
    expect(kept).toEqual({ firstName: "Marie", pcncTrainings: ["101"], maritalStatus: "MARRIED" });
  });
});
