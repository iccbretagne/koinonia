/** Spec 102 — PUT /api/integration/parcours/[id]/progress : qui coche quel jalon. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createSession } from "@/__mocks__/auth";

const mocks = {
  journeyChurchId: vi.fn(),
  getJourneyRoles: vi.fn(),
  isJourneyReferent: vi.fn(),
  listJourneyMilestones: vi.fn(),
  setJourneyProgress: vi.fn(),
};
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn().mockResolvedValue(createSession({ id: "u1" })) }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn().mockResolvedValue(undefined) }));
vi.mock("@/modules/integration", () => mocks);

const { PUT } = await import("../route");

const formation = { id: "m-form", label: "Formation", description: null, editors: ["FORMATION", "REFERENT"], minSteps: null, steps: [{ id: "s1", label: "PCNC 001", description: null }] };
const famille = { id: "m-fam", label: "Famille", description: null, editors: ["INTEGRATION"], minSteps: null, steps: [] };

const call = (body: unknown) =>
  PUT(new Request("http://localhost/api/integration/parcours/j1/progress", { method: "PUT", body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: "j1" }),
  });

describe("PUT /api/integration/parcours/[id]/progress", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.journeyChurchId.mockResolvedValue("c1");
    mocks.listJourneyMilestones.mockResolvedValue([famille, formation]);
    mocks.isJourneyReferent.mockResolvedValue(false);
    mocks.setJourneyProgress.mockResolvedValue([{ key: "s1", reachedAt: "2026-01-01" }]);
  });

  it("404 sans aucun lien avec le suivi (l'existence du dossier n'est pas révélée)", async () => {
    mocks.getJourneyRoles.mockResolvedValue({ manage: false, teams: [] });
    expect((await call({ milestoneId: "m-form", stepId: "s1", reached: true })).status).toBe(404);
    expect(mocks.setJourneyProgress).not.toHaveBeenCalled();
  });

  it("403 pour une équipe absente du jalon", async () => {
    mocks.getJourneyRoles.mockResolvedValue({ manage: false, teams: ["FORMATION"] });
    expect((await call({ milestoneId: "m-fam", reached: true })).status).toBe(403);
  });

  it("le pôle formation coche une étape de la Formation", async () => {
    mocks.getJourneyRoles.mockResolvedValue({ manage: false, teams: ["FORMATION"] });
    const res = await call({ milestoneId: "m-form", stepId: "s1", reached: true });
    expect(res.status).toBe(200);
    expect(mocks.setJourneyProgress).toHaveBeenCalledWith("j1", "c1", { milestoneId: "m-form", stepId: "s1", reached: true }, "u1");
  });

  it("le référent MSDP de la personne coche les jalons ouverts au référent", async () => {
    mocks.getJourneyRoles.mockResolvedValue({ manage: false, teams: [] });
    mocks.isJourneyReferent.mockResolvedValue(true);
    expect((await call({ milestoneId: "m-form", stepId: "s1", reached: true })).status).toBe(200);
    expect((await call({ milestoneId: "m-fam", reached: true })).status).toBe(403);
  });

  it("jalon archivé ou d'une autre église : 404", async () => {
    mocks.getJourneyRoles.mockResolvedValue({ manage: true, teams: [] });
    expect((await call({ milestoneId: "inconnu", reached: true })).status).toBe(404);
  });
});
