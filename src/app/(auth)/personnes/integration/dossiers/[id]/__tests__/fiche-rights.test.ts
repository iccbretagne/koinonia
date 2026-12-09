/** Tests — droits de la fiche à deux pistes (spec 100). */
import { describe, it, expect } from "vitest";
import { ficheRights, type FicheRightsInput } from "../fiche-rights";

const NONE: FicheRightsInput = {
  integrationAccess: null,
  isIntegrationSide: false,
  isMsdpTeam: false,
  careOverview: false,
  careQualify: false,
  isMsdpAssignee: false,
  followUp: { exists: true, sharedWithBerger: false },
  trainingRole: false,
  canStartFollowUp: false,
};

describe("ficheRights", () => {
  it("sans aucun droit : introuvable", () => {
    expect(ficheRights(NONE)).toBeNull();
  });

  it("conseiller d'intégration : intégration complète, MSDP en information seule", () => {
    const r = ficheRights({ ...NONE, integrationAccess: { scoped: false }, isIntegrationSide: true, canStartFollowUp: true })!;
    expect(r.integration).toBe("full");
    expect(r.msdp).toBe("status");
    expect(r.primary).toBe("integration");
    expect(r.integrationCollapsed).toBe(false);
    expect(r.canStartMsdp).toBe(false);
  });

  it("équipe MSDP : MSDP en détail, intégration repliée, piste MSDP d'abord", () => {
    const r = ficheRights({ ...NONE, integrationAccess: { scoped: false }, isMsdpTeam: true, trainingRole: true })!;
    expect(r.msdp).toBe("detail");
    expect(r.integration).toBe("full");
    expect(r.integrationCollapsed).toBe(true);
    expect(r.primary).toBe("msdp");
    expect(r.canShareWithBerger).toBe(true);
    expect(r.canEditTraining).toBe(true);
  });

  it("référent hors équipe (profil pastoral) : MSDP en détail, intégration en lecture seule", () => {
    const r = ficheRights({ ...NONE, isMsdpAssignee: true })!;
    expect(r.msdp).toBe("detail");
    expect(r.integration).toBe("readonly");
    expect(r.canEditTraining).toBe(true);
    expect(r.canShareWithBerger).toBe(true);
  });

  it("berger de la famille : nom du référent seulement, puis étapes une fois ouvert", () => {
    const berger = { ...NONE, integrationAccess: { scoped: true as const, inScope: true } };
    expect(ficheRights(berger)!.msdp).toBe("referent");
    expect(ficheRights(berger)!.integration).toBe("berger");
    expect(ficheRights({ ...berger, followUp: { exists: true, sharedWithBerger: true } })!.msdp).toBe("steps");
    expect(ficheRights(berger)!.canEditTraining).toBe(false);
  });

  it("berger d'une autre famille : introuvable", () => {
    expect(ficheRights({ ...NONE, integrationAccess: { scoped: true, inScope: false } })).toBeNull();
  });

  it("Secrétaire (integration:manage + care:view) : tout en détail, intégration d'abord", () => {
    const r = ficheRights({ ...NONE, integrationAccess: { scoped: false }, isIntegrationSide: true, careOverview: true })!;
    expect(r.msdp).toBe("detail");
    expect(r.primary).toBe("integration");
    expect(r.integrationCollapsed).toBe(false);
  });

  it("sans suivi : l'équipe peut le démarrer, le berger ne voit pas de piste MSDP", () => {
    const noFollowUp = { exists: false, sharedWithBerger: false };
    const team = ficheRights({ ...NONE, followUp: noFollowUp, integrationAccess: { scoped: false }, isIntegrationSide: true, canStartFollowUp: true })!;
    expect(team.canStartMsdp).toBe(true);
    expect(team.msdp).toBe("status");
    const berger = ficheRights({ ...NONE, followUp: noFollowUp, integrationAccess: { scoped: true, inScope: true } })!;
    expect(berger.msdp).toBe("none");
  });

  it("Référent soins pastoraux sans accès à l'intégration : suivi seul", () => {
    const r = ficheRights({ ...NONE, careOverview: true, careQualify: true })!;
    expect(r.integration).toBe("none");
    expect(r.msdp).toBe("detail");
    expect(r.canQualifyMsdp).toBe(true);
  });
});
