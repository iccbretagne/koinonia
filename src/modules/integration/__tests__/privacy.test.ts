import { describe, it, expect } from "vitest";
import { buildDefaultPrivacyNotice } from "../services/privacy";

describe("buildDefaultPrivacyNotice (spec 094)", () => {
  const text = buildDefaultPrivacyNotice("ICC Rennes");

  it("annonce 24 mois sans activité, sans prétendre à une suppression automatique", () => {
    expect(text).toContain("24 mois sans activité");
    expect(text).toContain("ne déclenche pas de suppression automatique");
    expect(text).toContain("demander à tout moment leur suppression");
  });

  it("ne publie aucune adresse email et renvoie au secrétariat", () => {
    expect(text).not.toMatch(/@/);
    expect(text).toContain("auprès du secrétariat de l'église");
  });

  it("liste les données, dont appel au salut et message de soin pastoral", () => {
    expect(text).toContain("appel au salut");
    expect(text).toContain("message de soin pastoral");
  });

  it("mentionne le service d'adresses public et Cloudflare, sans promettre qu'aucune donnée ne sort", () => {
    expect(text).toContain("api-adresse.data.gouv.fr");
    expect(text).toContain("Cloudflare");
    expect(text).not.toContain("Rien n'est transmis à l'extérieur");
  });

  it("texte simple : aucune balise HTML produite", () => {
    expect(text).not.toMatch(/<[a-z]/i);
  });
});
