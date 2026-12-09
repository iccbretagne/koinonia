/** Spec 102 — paramétrage des jalons et cochage : règles qui protègent l'historique. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { saveJourneyMilestones, setJourneyProgress, ensureJourneyMilestones } = await import("../services/journey-milestones");

const formation = {
  id: "m-form",
  label: "Formation",
  archivedAt: null,
  steps: [
    { id: "s1", label: "PCNC 001", archivedAt: null, _count: { progress: 1 } },
    { id: "s2", label: "PCNC 101", archivedAt: null, _count: { progress: 0 } },
  ],
  _count: { progress: 1 },
};
const famille = { id: "m-fam", label: "Famille", archivedAt: null, steps: [], _count: { progress: 1 } };

type Call = { where: { id: string }; data: { position: number; archivedAt: Date | null } };
const summary = (a: Call) => [a.where.id, a.data.position, a.data.archivedAt !== null];
const input = (milestones: unknown[]) => ({ churchId: "c1", milestones }) as never;
const keepFormation = { id: "m-form", label: "Formation", description: null, editors: [], minSteps: null, archived: false };

describe("saveJourneyMilestones", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.journeyMilestone.findMany.mockResolvedValue([formation, famille] as never);
  });

  it("refuse (409) de supprimer un jalon déjà coché", async () => {
    await expect(
      saveJourneyMilestones("c1", input([{ ...keepFormation, steps: [{ id: "s1", label: "PCNC 001", archived: false }, { id: "s2", label: "PCNC 101", archived: false }] }]))
    ).rejects.toMatchObject({ statusCode: 409 });
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it("refuse (409) de supprimer une étape déjà cochée", async () => {
    await expect(
      saveJourneyMilestones(
        "c1",
        input([
          { ...keepFormation, steps: [{ id: "s2", label: "PCNC 101", archived: false }] },
          { id: "m-fam", label: "Famille", description: null, editors: [], minSteps: null, archived: false, steps: [] },
        ])
      )
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("refuse (409) d'ajouter des étapes à un jalon simple déjà coché", async () => {
    await expect(
      saveJourneyMilestones(
        "c1",
        input([
          { ...keepFormation, steps: [{ id: "s1", label: "PCNC 001", archived: false }, { id: "s2", label: "PCNC 101", archived: false }] },
          { id: "m-fam", label: "Famille", description: null, editors: [], minSteps: null, archived: false, steps: [{ label: "Étape" }] },
        ])
      )
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it("refuse (400) un seuil supérieur au nombre d'étapes actives", async () => {
    await expect(
      saveJourneyMilestones(
        "c1",
        input([
          { ...keepFormation, minSteps: 3, steps: [{ id: "s1", label: "PCNC 001", archived: false }, { id: "s2", label: "PCNC 101", archived: false }] },
          { id: "m-fam", label: "Famille", description: null, editors: [], minSteps: null, archived: false, steps: [] },
        ])
      )
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it("refuse (404) un identifiant d'une autre église", async () => {
    await expect(saveJourneyMilestones("c1", input([{ ...keepFormation, id: "autre", steps: [] }]))).rejects.toMatchObject({ statusCode: 404 });
  });

  it("archive au lieu de supprimer, et enregistre l'ordre reçu", async () => {
    prismaMock.journeyMilestone.update.mockImplementation(({ where }: { where: { id: string } }) => Promise.resolve({ id: where.id }) as never);
    await saveJourneyMilestones(
      "c1",
      input([
        { id: "m-fam", label: "Famille", description: null, editors: ["INTEGRATION"], minSteps: null, archived: true, steps: [] },
        { ...keepFormation, steps: [{ id: "s2", label: "PCNC 101", archived: false }, { id: "s1", label: "PCNC 001", archived: true }] },
      ])
    );
    expect(prismaMock.journeyMilestone.deleteMany).not.toHaveBeenCalled();
    const updates = prismaMock.journeyMilestone.update.mock.calls.map((c) => summary(c[0]));
    expect(updates).toEqual([
      ["m-fam", 0, true],
      ["m-form", 1, false],
    ]);
    const steps = prismaMock.journeyMilestoneStep.update.mock.calls.map((c) => summary(c[0]));
    expect(steps).toEqual([
      ["s2", 0, false],
      ["s1", 1, true],
    ]);
  });
});

describe("setJourneyProgress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.journeyProgress.findMany.mockResolvedValue([]);
  });

  it("jalon d'une autre église ou archivé : 404", async () => {
    prismaMock.journeyMilestone.findFirst.mockResolvedValue(null);
    await expect(setJourneyProgress("j1", "c1", { milestoneId: "x", reached: true }, "u1")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("jalon à étapes sans étape : 400 ; étape étrangère : 404", async () => {
    prismaMock.journeyMilestone.findFirst.mockResolvedValue({ id: "m-form", steps: [{ id: "s1" }] } as never);
    await expect(setJourneyProgress("j1", "c1", { milestoneId: "m-form", reached: true }, "u1")).rejects.toMatchObject({ statusCode: 400 });
    await expect(setJourneyProgress("j1", "c1", { milestoneId: "m-form", stepId: "zz", reached: true }, "u1")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("coche une étape (clé = étape) et décoche un jalon simple", async () => {
    prismaMock.journeyMilestone.findFirst.mockResolvedValue({ id: "m-form", steps: [{ id: "s1" }] } as never);
    const now = new Date("2026-06-01T10:00:00Z");
    await setJourneyProgress("j1", "c1", { milestoneId: "m-form", stepId: "s1", reached: true }, "u1", now);
    expect(prismaMock.journeyProgress.upsert).toHaveBeenCalledWith({
      where: { journeyId_key: { journeyId: "j1", key: "s1" } },
      create: { journeyId: "j1", milestoneId: "m-form", stepId: "s1", key: "s1", reachedAt: now, byId: "u1" },
      update: {},
    });
    prismaMock.journeyMilestone.findFirst.mockResolvedValue({ id: "m-fam", steps: [] } as never);
    await setJourneyProgress("j1", "c1", { milestoneId: "m-fam", reached: false }, "u1");
    expect(prismaMock.journeyProgress.deleteMany).toHaveBeenCalledWith({ where: { journeyId: "j1", key: "m-fam" } });
  });
});

describe("ensureJourneyMilestones", () => {
  beforeEach(() => vi.clearAllMocks());

  it("crée le jeu par défaut une seule fois", async () => {
    prismaMock.journeyMilestone.count.mockResolvedValue(0);
    await ensureJourneyMilestones("c1");
    expect(prismaMock.journeyMilestone.create).toHaveBeenCalledTimes(5);
    prismaMock.journeyMilestone.count.mockResolvedValue(5);
    vi.clearAllMocks();
    prismaMock.journeyMilestone.count.mockResolvedValue(5);
    await ensureJourneyMilestones("c1");
    expect(prismaMock.journeyMilestone.create).not.toHaveBeenCalled();
  });
});
