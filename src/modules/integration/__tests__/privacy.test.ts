import { describe, it, expect } from "vitest";
import { buildDefaultPrivacyNotice } from "../services/privacy";

describe("buildDefaultPrivacyNotice (spec 094)", () => {
  it("annonce la conservation de 24 mois et le contact du secrétariat", () => {
    const text = buildDefaultPrivacyNotice("ICC Rennes", "secretariat@example.org");
    expect(text).toContain("24 mois sans activité");
    expect(text).toContain("secretariat@example.org");
    expect(text).toContain("ICC Rennes");
  });

  it("sans email de secrétariat, renvoie vers le secrétariat de l'église", () => {
    expect(buildDefaultPrivacyNotice("ICC Rennes", null)).toContain("auprès du secrétariat de l'église");
  });

  it("texte simple : aucune balise HTML produite", () => {
    expect(buildDefaultPrivacyNotice("ICC Rennes", "a@b.fr")).not.toMatch(/<[a-z]/i);
  });
});
