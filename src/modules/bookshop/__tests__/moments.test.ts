// Spec 097, lot 8b : moments proposés à la caisse, alignés sur ceux déjà employés par l'église.
import { describe, expect, it } from "vitest";
import { momentChoices, SERVICE_MOMENTS } from "../schemas";

describe("momentChoices", () => {
  it("sans historique, propose la liste par défaut", () => {
    expect(momentChoices([])).toEqual([...SERVICE_MOMENTS]);
  });

  it("remplace un moment par défaut par la variante déjà employée, puis ajoute les autres", () => {
    expect(momentChoices(["1er Culte (Principal)", "Occasion spéciale", "2e Culte (Jeunes EJP)", "Veillée"])).toEqual([
      "1er Culte (Principal)",
      "2e Culte (Jeunes EJP)",
      "Occasion spéciale",
      "En semaine / Autre",
      "Veillée",
    ]);
  });

  it("ignore la casse et ne prend qu'une variante par moment", () => {
    expect(momentChoices(["1ER CULTE matin", "1er culte soir"])).toEqual(["1ER CULTE matin", "2e Culte", "Occasion spéciale", "En semaine / Autre", "1er culte soir"]);
  });
});
