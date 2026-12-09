/** Spec 102 — jalons du suivi des arrivants : règles pures (état, avancement, droits, statistiques). */
import { describe, it, expect } from "vitest";
import {
  canEditMilestone,
  editableMilestoneIds,
  journeyCohorts,
  journeyMilestonesSchema,
  journeyScore,
  milestoneChipLabel,
  milestoneState,
  milestoneStats,
  readEditors,
  type JourneyMilestoneDef,
} from "../schemas";

const famille: JourneyMilestoneDef = { id: "m-fam", label: "Famille", description: null, editors: ["INTEGRATION"], minSteps: null, steps: [] };
const formation: JourneyMilestoneDef = {
  id: "m-form",
  label: "Formation",
  description: null,
  editors: ["FORMATION", "MSDP", "REFERENT"],
  minSteps: null,
  steps: [
    { id: "s1", label: "PCNC 001", description: null },
    { id: "s2", label: "PCNC 101", description: null },
    { id: "s3", label: "PCNC 201", description: null },
    { id: "s4", label: "RTT", description: null },
  ],
};

describe("milestoneState", () => {
  it("jalon simple : atteint ou non, avec sa date", () => {
    expect(milestoneState(famille, [])).toMatchObject({ status: "none", done: 0, needed: 1 });
    const s = milestoneState(famille, [{ key: "m-fam", reachedAt: "2026-03-01T10:00:00Z" }]);
    expect(s.status).toBe("done");
    expect(s.reachedAt?.toISOString()).toBe("2026-03-01T10:00:00.000Z");
  });

  it("jalon à étapes : en cours puis atteint quand toutes les étapes sont faites", () => {
    const two = [
      { key: "s3", reachedAt: "2026-02-01T00:00:00Z" },
      { key: "s1", reachedAt: "2026-01-01T00:00:00Z" },
    ];
    expect(milestoneState(formation, two)).toMatchObject({ status: "partial", done: 2, needed: 4, total: 4, reachedAt: null });
    const all = [...two, { key: "s2", reachedAt: "2026-03-01T00:00:00Z" }, { key: "s4", reachedAt: "2026-04-01T00:00:00Z" }];
    expect(milestoneState(formation, all).reachedAt?.toISOString()).toBe("2026-04-01T00:00:00.000Z");
  });

  it("seuil « au moins N » : la date est celle de la N-ième étape", () => {
    const m = { ...formation, minSteps: 2 };
    const rows = [
      { key: "s4", reachedAt: "2026-05-01T00:00:00Z" },
      { key: "s1", reachedAt: "2026-01-01T00:00:00Z" },
      { key: "s2", reachedAt: "2026-02-01T00:00:00Z" },
    ];
    const s = milestoneState(m, rows);
    expect(s.status).toBe("done");
    expect(s.reachedAt?.toISOString()).toBe("2026-02-01T00:00:00.000Z");
  });

  it("ignore les coches d'autres jalons ou d'étapes archivées (absentes de la définition)", () => {
    expect(milestoneState(formation, [{ key: "archivee", reachedAt: "2026-01-01" }, { key: "m-fam", reachedAt: "2026-01-01" }]).status).toBe("none");
  });

  it("seuil supérieur au nombre d'étapes actives : ramené à toutes", () => {
    expect(milestoneState({ ...formation, minSteps: 9 }, [{ key: "s1", reachedAt: "2026-01-01" }]).needed).toBe(4);
  });
});

describe("avancement et pastilles", () => {
  it("un jalon en cours compte pour sa part (la Formation n'est plus perdue)", () => {
    const rows = [
      { key: "m-fam", reachedAt: "2026-01-01" },
      { key: "s1", reachedAt: "2026-01-01" },
    ];
    expect(journeyScore([famille, formation], rows)).toBeCloseTo((1 + 0.25) / 2);
    expect(journeyScore([], rows)).toBe(0);
  });

  it("libellé de pastille : « Formation 1/4 » en cours, le libellé seul sinon", () => {
    const rows = [{ key: "s1", reachedAt: "2026-01-01" }];
    expect(milestoneChipLabel(formation, milestoneState(formation, rows))).toBe("Formation 1/4");
    expect(milestoneChipLabel(formation, milestoneState(formation, []))).toBe("Formation 0/4");
    expect(milestoneChipLabel(famille, milestoneState(famille, []))).toBe("Famille");
  });
});

describe("droits de cocher", () => {
  it("integration:manage coche tout ; une équipe, ses jalons", () => {
    expect(canEditMilestone(formation, { manage: true, teams: [] })).toBe(true);
    expect(canEditMilestone(formation, { manage: false, teams: ["FORMATION"] })).toBe(true);
    expect(canEditMilestone(famille, { manage: false, teams: ["FORMATION"] })).toBe(false);
  });

  it("le référent MSDP de la personne ne coche que les jalons ouverts au référent", () => {
    const roles = { manage: false, teams: [] as const };
    expect(editableMilestoneIds([famille, formation], roles, false)).toEqual([]);
    expect(editableMilestoneIds([famille, formation], roles, true)).toEqual(["m-form"]);
  });

  it("lecture tolérante de la colonne JSON", () => {
    expect(readEditors(["MSDP", "INCONNU", "INTEGRATION"])).toEqual(["INTEGRATION", "MSDP"]);
    expect(readEditors(null)).toEqual([]);
  });
});

describe("paramétrage", () => {
  it("valide un jeu et refuse un libellé vide ou une équipe inconnue", () => {
    const ok = journeyMilestonesSchema.safeParse({
      churchId: "c1",
      milestones: [{ label: " Formation ", editors: ["FORMATION"], minSteps: null, steps: [{ label: "PCNC 001" }] }],
    });
    expect(ok.success && ok.data.milestones[0].label).toBe("Formation");
    expect(journeyMilestonesSchema.safeParse({ churchId: "c1", milestones: [{ label: "", editors: [], minSteps: null, steps: [] }] }).success).toBe(false);
    expect(journeyMilestonesSchema.safeParse({ churchId: "c1", milestones: [{ label: "X", editors: ["BERGER"], minSteps: null, steps: [] }] }).success).toBe(false);
  });
});

describe("statistiques", () => {
  const journeys = [
    { createdAt: "2026-01-01T00:00:00Z", progress: [{ key: "m-fam", reachedAt: "2026-01-11T00:00:00Z" }, { key: "s1", reachedAt: "2026-01-05T00:00:00Z" }] },
    { createdAt: "2026-01-10T00:00:00Z", progress: [{ key: "m-fam", reachedAt: "2026-01-30T00:00:00Z" }] },
    { createdAt: "2026-02-10T00:00:00Z", progress: [] },
  ];

  it("par jalon : atteints, en cours, délai médian, détail des étapes", () => {
    const [fam, form] = milestoneStats([famille, formation], journeys);
    expect(fam).toMatchObject({ done: 2, partial: 0, medianDays: 15 });
    expect(form).toMatchObject({ done: 0, partial: 1, medianDays: null });
    expect(form.steps.map((s) => s.done)).toEqual([1, 0, 0, 0]);
  });

  it("cohortes par mois d'ouverture, les plus récentes d'abord", () => {
    const cohorts = journeyCohorts([famille, formation], journeys, 3, new Date("2026-02-20T12:00:00Z"));
    expect(cohorts.map((c) => c.month)).toEqual(["2026-02", "2026-01", "2025-12"]);
    expect(cohorts[1]).toEqual({ month: "2026-01", count: 2, done: [2, 0] });
    expect(cohorts[0]).toEqual({ month: "2026-02", count: 1, done: [0, 0] });
  });
});
