/** Tests — ce que chaque niveau de lecture du suivi MSDP envoie au navigateur. */
import { describe, it, expect } from "vitest";
import { projectFollowUp, type FicheFollowUp } from "../project-followup";

const at = new Date("2026-05-01T10:00:00Z");
const full = {
  id: "f1",
  status: "CONTACTED",
  assignedConseillerMsdpId: "u1",
  assignedConseillerMsdp: { id: "u1", name: "Marc", email: "marc@example.org" },
  assignedProfile: null,
  assignedAt: at,
  contactedAt: at,
  inFormationAt: null,
  completedAt: null,
  abandonedAt: null,
  notes: "confidentiel",
  createdAt: at,
  sharedWithBergerAt: at,
  phone: "0600000000",
} as FicheFollowUp;

const json = (level: Parameters<typeof projectFollowUp>[1], f = full) => JSON.stringify(projectFollowUp(f, level));

describe("projectFollowUp", () => {
  it("none, ou aucun suivi : rien", () => {
    expect(projectFollowUp(full, "none")).toBeNull();
    expect(projectFollowUp(null, "detail")).toBeNull();
  });

  it("referent : le nom seulement", () => {
    expect(json("referent")).toContain("Marc");
    for (const hidden of ["CONTACTED", "2026-05-01", "confidentiel", "marc@example.org", "0600000000"]) {
      expect(json("referent"), hidden).not.toContain(hidden);
    }
  });

  it("status : pris en charge ou non, sans étape, date ni référent", () => {
    expect(projectFollowUp(full, "status")!.status).toBe("ASSIGNED");
    expect(projectFollowUp({ ...full, status: "COMPLETED" }, "status")!.status).toBe("COMPLETED");
    for (const hidden of ["Marc", "2026-05-01", "confidentiel", "marc@example.org"]) {
      expect(json("status"), hidden).not.toContain(hidden);
    }
  });

  it("steps : étapes datées, sans notes ni email", () => {
    expect(projectFollowUp(full, "steps")).toMatchObject({ status: "CONTACTED", contactedAt: at, notes: null });
    expect(json("steps")).not.toContain("marc@example.org");
  });

  it("detail : notes comprises, champs non affichés exclus", () => {
    expect(projectFollowUp(full, "detail")).toMatchObject({ notes: "confidentiel", assignedConseillerMsdpId: "u1", sharedWithBergerAt: at });
    expect(json("detail")).not.toContain("0600000000");
  });
});
