/** Tests — spec 100 : pistes ouvertes, étape « familles comprises », piste Intégration fermée, retard de supervision. */
import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
import { computeFamilyTransitionData, type FamilyActor, type FamilyRequestState } from "../services/family-state";
import { draftAnswersSchema, familyPatchSchema, openTracks } from "../schemas";
import { integrationLateness } from "../services/supervision";

const now = new Date("2026-12-13T10:00:00Z");
const DEFAULT_INTEGRATION_SETTINGS = { recontactDelayDays: 60, missionDelayDays: 30 };
const TEAM: FamilyActor = { isIntegrationMember: true, isAssignedBerger: false };
const BERGER: FamilyActor = { isIntegrationMember: false, isAssignedBerger: true };
const STRANGER: FamilyActor = { isIntegrationMember: false, isAssignedBerger: false };
const base: FamilyRequestState = { status: "CONTACTED", waitingFrom: null, assignedFamilyId: 3, assignedBergerId: "b3", intention: null };
const parse = (b: unknown) => familyPatchSchema.parse(b) as Exclude<ReturnType<typeof familyPatchSchema.parse>, { action: "reopen" }>;

describe("openTracks", () => {
  it("nouvel arrivant seul, converti seul, les deux, formulaire historique", () => {
    expect(openTracks({ firstVisit: true, salvationCall: false })).toEqual({ integration: true, msdp: false });
    expect(openTracks({ firstVisit: false, salvationCall: true })).toEqual({ integration: false, msdp: true });
    expect(openTracks({ firstVisit: true, salvationCall: true })).toEqual({ integration: true, msdp: true });
    expect(openTracks({ firstVisit: null, salvationCall: true })).toEqual({ integration: true, msdp: true });
    // Habitué sans appel au salut : il veut rencontrer du monde, la piste Intégration reste ouverte.
    expect(openTracks({ firstVisit: false, salvationCall: false })).toEqual({ integration: true, msdp: false });
  });
});

describe("étape « familles comprises » (explain)", () => {
  it("berger ou équipe, depuis CONTACTED : horodatage sans changement de statut", () => {
    expect(computeFamilyTransitionData(base, parse({ action: "explain" }), BERGER, now).data).toEqual({ familiesExplainedAt: now });
    expect(computeFamilyTransitionData(base, parse({ action: "explain", done: false }), TEAM, now).data).toEqual({ familiesExplainedAt: null });
  });
  it("refusée hors CONTACTED ou à un tiers", () => {
    expect(() => computeFamilyTransitionData({ ...base, status: "ASSIGNED" }, parse({ action: "explain" }), BERGER, now)).toThrow(/CONTACTED/);
    expect(() => computeFamilyTransitionData(base, parse({ action: "explain" }), STRANGER, now)).toThrow();
  });
  it("le renvoi à l'équipe efface l'étape", () => {
    const r = computeFamilyTransitionData(base, parse({ action: "handback", reason: "hors secteur" }), BERGER, now);
    expect(r.data.familiesExplainedAt).toBeNull();
  });
});

describe("piste Intégration fermée (nouveau converti déjà connu)", () => {
  const trackless = { ...base, status: "SUBMITTED" as const, assignedFamilyId: null, assignedBergerId: null, integrationTrack: false };
  it("seules note, modification et ouverture de la piste sont permises", () => {
    expect(() => computeFamilyTransitionData(trackless, parse({ action: "assign", assignedFamilyId: 1, assignedFamilyName: "F1", assignedBergerId: "b1" }), TEAM, now)).toThrow(/piste Intégration/);
    expect(computeFamilyTransitionData(trackless, parse({ action: "note", notes: "x" }), TEAM, now).data).toEqual({ notes: "x" });
    expect(computeFamilyTransitionData(trackless, parse({ action: "openTrack" }), TEAM, now).data).toEqual({ integrationTrack: true });
  });
  it("ouvrir la piste : équipe seulement, et une seule fois", () => {
    expect(() => computeFamilyTransitionData(trackless, parse({ action: "openTrack" }), BERGER, now)).toThrow();
    expect(() => computeFamilyTransitionData(base, parse({ action: "openTrack" }), TEAM, now)).toThrow(/déjà ouverte/);
  });
});

describe("brouillon du formulaire", () => {
  it("n'accepte jamais l'appel au salut", () => {
    expect(draftAnswersSchema.safeParse({ firstName: "Paul", salvationCall: true }).success).toBe(false);
    expect(draftAnswersSchema.safeParse({ firstName: "Paul", firstVisit: true, intention: "OTHER", intentionOther: "Servir" }).success).toBe(true);
  });
});

describe("integrationLateness", () => {
  const day = 86_400_000;
  const r = (over: Partial<Parameters<typeof integrationLateness>[0]>) => ({
    status: "SUBMITTED",
    submittedAt: now,
    updatedAt: now,
    waitingSince: null,
    lastRelanceAt: null,
    integrationTrack: true,
    ...over,
  });
  it("reçue sans berger depuis plus de 7 jours", () => {
    expect(integrationLateness(r({ submittedAt: new Date(now.getTime() - 10 * day) }), DEFAULT_INTEGRATION_SETTINGS, now)).toBe("Sans berger depuis 10 jours");
    expect(integrationLateness(r({ submittedAt: new Date(now.getTime() - 3 * day) }), DEFAULT_INTEGRATION_SETTINGS, now)).toBeNull();
  });
  it("étape du berger sans avancée", () => {
    expect(integrationLateness(r({ status: "CONTACTED", updatedAt: new Date(now.getTime() - 9 * day) }), DEFAULT_INTEGRATION_SETTINGS, now)).toBe("Pas d'avancée depuis 9 jours");
  });
  it("clos ou sans piste : jamais en retard", () => {
    expect(integrationLateness(r({ status: "INTEGRATED", updatedAt: new Date(0) }), DEFAULT_INTEGRATION_SETTINGS, now)).toBeNull();
    expect(integrationLateness(r({ integrationTrack: false, submittedAt: new Date(0) }), DEFAULT_INTEGRATION_SETTINGS, now)).toBeNull();
  });
});
