/**
 * Tests — spec 094 : machine à états des demandes sans famille (DISCOVER/ACCOMPANY).
 * Matrice état × action × intention ; `null` et JOIN_FAMILY restent strictement inchangés.
 */
import { describe, it, expect } from "vitest";
import {
  computeFamilyTransitionData,
  computeReopenData,
  type FamilyRequestState,
  type FamilyActor,
} from "../services/family-state";
import { familyPatchSchema } from "../schemas";
import type { FamilyIntegrationStatus } from "@/generated/prisma/client";

const now = new Date("2026-11-28T10:00:00Z");
const TEAM: FamilyActor = { isIntegrationMember: true, isAssignedBerger: false };
const BERGER: FamilyActor = { isIntegrationMember: false, isAssignedBerger: true };
const STRANGER: FamilyActor = { isIntegrationMember: false, isAssignedBerger: false };

function req(
  status: FamilyIntegrationStatus,
  intention: string | null,
  overrides: Partial<FamilyRequestState> = {}
): FamilyRequestState {
  return { status, intention, waitingFrom: null, assignedFamilyId: null, assignedBergerId: null, ...overrides };
}

const ASSIGN = { action: "assign", assignedFamilyId: 3, assignedFamilyName: "F3", assignedBergerId: "b3" } as const;
const FAMILYLESS = ["DISCOVER", "ACCOMPANY"] as const;
const WITH_FAMILY = [null, "JOIN_FAMILY"] as const;

describe.each(FAMILYLESS)("intention %s — sans famille", (intention) => {
  it("contact depuis SUBMITTED par l'équipe, sans famille ni berger", () => {
    const { data } = computeFamilyTransitionData(req("SUBMITTED", intention), { action: "contact" }, TEAM, now);
    expect(data).toEqual({ status: "CONTACTED", contactedAt: now });
  });

  it("contact depuis SUBMITTED refusé sans droit d'équipe (berger, étranger)", () => {
    for (const actor of [BERGER, STRANGER])
      expect(() => computeFamilyTransitionData(req("SUBMITTED", intention), { action: "contact" }, actor, now)).toThrow(
        /réservée/
      );
  });

  it("complete CONTACTED → ACCOMPANIED avec accompaniedAt", () => {
    const { data } = computeFamilyTransitionData(req("CONTACTED", intention), { action: "complete" }, TEAM, now);
    expect(data).toEqual({ status: "ACCOMPANIED", accompaniedAt: now });
  });

  it.each(["SUBMITTED", "ASSIGNED", "WHATSAPP_ADDED", "INTEGRATED", "ABANDONED", "ACCOMPANIED", "WAITING_RECONTACT"] as const)(
    "complete refusé depuis %s",
    (status) => {
      expect(() => computeFamilyTransitionData(req(status, intention), { action: "complete" }, TEAM, now)).toThrow(
        /Transition invalide/
      );
    }
  );

  it("complete refusé sans droit", () => {
    expect(() => computeFamilyTransitionData(req("CONTACTED", intention), { action: "complete" }, STRANGER, now)).toThrow(
      /réservée/
    );
  });

  it("complete refusé quand une famille ou un berger est affecté", () => {
    for (const o of [{ assignedFamilyId: 3 }, { assignedBergerId: "b3" }])
      expect(() => computeFamilyTransitionData(req("CONTACTED", intention, o), { action: "complete" }, TEAM, now)).toThrow(
        /déjà affecté/
      );
  });

  it("transmission au département mission refusée (aucune adresse)", () => {
    expect(() =>
      computeFamilyTransitionData(req("SUBMITTED", intention), { action: "wait", waitingKind: "MISSION" }, TEAM, now)
    ).toThrow(/sans famille/);
  });

  it("assign permis depuis CONTACTED (affectation tardive), avec notification du berger", () => {
    const r = computeFamilyTransitionData(req("CONTACTED", intention), ASSIGN, TEAM, now);
    expect(r.data).toMatchObject({ status: "ASSIGNED", assignedFamilyId: 3, assignedBergerId: "b3" });
    expect(r.notifyAssignedBergerId).toBe("b3");
  });

  it.each(["WHATSAPP_ADDED", "INTEGRATED", "ACCOMPANIED", "ABANDONED"] as const)("assign refusé depuis %s", (status) => {
    expect(() => computeFamilyTransitionData(req(status, intention), ASSIGN, TEAM, now)).toThrow(/Transition invalide/);
  });

  it("whatsapp et integrate refusés sans famille, même depuis CONTACTED", () => {
    expect(() => computeFamilyTransitionData(req("CONTACTED", intention), { action: "whatsapp" }, TEAM, now)).toThrow(
      /affectez d'abord une famille/
    );
    expect(() => computeFamilyTransitionData(req("WHATSAPP_ADDED", intention), { action: "integrate" }, TEAM, now)).toThrow(
      /affectez d'abord une famille/
    );
  });

  it("whatsapp permis une fois une famille affectée plus tard", () => {
    const { data } = computeFamilyTransitionData(
      req("CONTACTED", intention, { assignedFamilyId: 3, assignedBergerId: "b3" }),
      { action: "whatsapp" },
      BERGER,
      now
    );
    expect(data).toMatchObject({ status: "WHATSAPP_ADDED" });
  });

  it("attente et reprise restent possibles depuis CONTACTED sans berger (équipe)", () => {
    const wait = computeFamilyTransitionData(
      req("CONTACTED", intention),
      { action: "wait", waitingKind: "RECONTACT" },
      TEAM,
      now
    );
    expect(wait.data).toMatchObject({ status: "WAITING_RECONTACT", waitingFrom: "CONTACTED" });
    const resume = computeFamilyTransitionData(
      req("WAITING_RECONTACT", intention, { waitingFrom: "CONTACTED" }),
      { action: "resume" },
      TEAM,
      now
    );
    expect(resume.data).toMatchObject({ status: "CONTACTED" });
  });

  it("renvoi à l'équipe refusé quand aucun berger n'est en charge", () => {
    expect(() =>
      computeFamilyTransitionData(req("CONTACTED", intention), { action: "handback", reason: "x" }, TEAM, now)
    ).toThrow(/aucun berger/);
  });

  it("abandon permis depuis CONTACTED, refusé depuis ACCOMPANIED", () => {
    const body = { action: "abandon", abandonReasonCode: "OTHER" } as const;
    expect(computeFamilyTransitionData(req("CONTACTED", intention), body, TEAM, now).data).toMatchObject({
      status: "ABANDONED",
    });
    expect(() => computeFamilyTransitionData(req("ACCOMPANIED", intention), body, TEAM, now)).toThrow(
      /accompagnement terminé/
    );
  });

  it("reopen d'un accompagnement terminé : retour au premier contact ou à zéro, équipe seule", () => {
    const done = req("ACCOMPANIED", intention);
    expect(computeReopenData(done, "resume", [], TEAM).data).toEqual({ status: "CONTACTED", accompaniedAt: null });
    expect(computeReopenData(done, "restart", [], TEAM).data).toMatchObject({ status: "SUBMITTED", accompaniedAt: null });
    expect(() => computeReopenData(done, "resume", [], BERGER)).toThrow(/réservée/);
  });

  it("reopen refusé depuis un autre statut que ABANDONED/ACCOMPANIED", () => {
    expect(() => computeReopenData(req("CONTACTED", intention), "resume", [], TEAM)).toThrow(/rouvert/);
  });
});

describe.each(WITH_FAMILY)("intention %s — transitions inchangées", (intention) => {
  it("contact depuis SUBMITTED toujours refusé", () => {
    expect(() => computeFamilyTransitionData(req("SUBMITTED", intention), { action: "contact" }, TEAM, now)).toThrow(
      /Transition invalide/
    );
  });

  it("assign depuis CONTACTED toujours refusé", () => {
    expect(() => computeFamilyTransitionData(req("CONTACTED", intention), ASSIGN, TEAM, now)).toThrow(/SUBMITTED ou ASSIGNED/);
  });

  it("complete refusé (réservé aux demandes sans famille)", () => {
    expect(() =>
      computeFamilyTransitionData(
        req("CONTACTED", intention, { assignedFamilyId: 3, assignedBergerId: "b3" }),
        { action: "complete" },
        TEAM,
        now
      )
    ).toThrow(/sans famille/);
  });

  it("whatsapp depuis CONTACTED sans famille enregistrée : règle historique (aucun contrôle de famille)", () => {
    const { data } = computeFamilyTransitionData(req("CONTACTED", intention), { action: "whatsapp" }, TEAM, now);
    expect(data).toMatchObject({ status: "WHATSAPP_ADDED" });
  });

  it("renvoi à l'équipe : règle historique", () => {
    const { data } = computeFamilyTransitionData(
      req("CONTACTED", intention),
      { action: "handback", reason: "x" },
      TEAM,
      now
    );
    expect(data).toMatchObject({ status: "SUBMITTED" });
  });
});

describe("familyPatchSchema — complete", () => {
  it("accepte l'action complete", () => {
    expect(familyPatchSchema.safeParse({ action: "complete" }).success).toBe(true);
  });
});
