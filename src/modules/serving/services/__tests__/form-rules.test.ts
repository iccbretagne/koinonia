import { describe, expect, it } from "vitest";
import { parseApplicationAnswers, CONTACT_REQUIRED } from "../form-rules";
import { DEFAULT_SERVING_FORM } from "../default-form";
import type { ServingFormDefinition } from "../../form-schema";

const base = { firstName: " Marie ", lastName: "Kouassi", birthDate: "1995-04-12" };

describe("parseApplicationAnswers (spec 103)", () => {
  it("valide les réponses et tire l'identité des questions à rôle", () => {
    const { values, identity } = parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, email: "Marie@Example.org", baptized: true, baptismPlace: "Rennes" });
    expect(identity).toEqual({
      firstName: "Marie",
      lastName: "Kouassi",
      birthDate: new Date("1995-04-12T00:00:00Z"),
      phone: null,
      email: "marie@example.org",
    });
    expect(values.baptismPlace).toBe("Rennes");
  });

  it("refuse un envoi sans téléphone ni email ; un seul des deux suffit", () => {
    expect(() => parseApplicationAnswers(DEFAULT_SERVING_FORM, base)).toThrow(CONTACT_REQUIRED);
    expect(parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, phone: "06 12 34 56 78" }).identity.phone).toBe("06 12 34 56 78");
  });

  it("l'église peut rendre le téléphone obligatoire en plus", () => {
    const def: ServingFormDefinition = structuredClone(DEFAULT_SERVING_FORM);
    def.sections[1].questions.find((q) => q.key === "phone")!.required = true;
    expect(() => parseApplicationAnswers(def, { ...base, email: "a@b.fr" })).toThrow(/obligatoire/);
  });

  it("une question masquée par sa condition n'est pas enregistrée", () => {
    const { values } = parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, phone: "0612345678", baptized: false, baptismPlace: "fantôme" });
    expect(values.baptismPlace).toBeUndefined();
  });

  it("l'identité suit les rôles quels que soient les libellés et les clés", () => {
    const def: ServingFormDefinition = structuredClone(DEFAULT_SERVING_FORM);
    const first = def.sections[0].questions.find((q) => q.role === "firstName")!;
    first.label = "Comment t'appelles-tu ?";
    first.key = "q_prenom";
    const { identity } = parseApplicationAnswers(def, { q_prenom: "Ana", lastName: "B", birthDate: "2000-01-01", email: "a@b.fr" });
    expect(identity.firstName).toBe("Ana");
  });

  it("conserve les contrôles d'origine : date de naissance passée, email valide, longueur", () => {
    expect(() => parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, birthDate: "2999-01-01", phone: "0612345678" })).toThrow(/futur/);
    expect(() => parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, email: "pas-un-email" })).toThrow(/email invalide/);
    expect(() => parseApplicationAnswers(DEFAULT_SERVING_FORM, { ...base, phone: "0612345678", firstName: "x".repeat(101) })).toThrow(/100 caractères/);
  });
});
