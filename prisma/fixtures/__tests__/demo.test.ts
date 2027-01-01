import { describe, it, expect } from "vitest";
import {
  DEMO_DEPARTMENTS,
  DEMO_EMAIL_DOMAIN,
  DEMO_MINISTRIES,
  DEMO_PEOPLE,
  DEMO_PROFILE_KEYS,
  DEMO_USERS,
} from "../demo";

// Prénoms déjà employés en dur par seed-dev.ts (RDV pastoral, intégration, candidature).
const NAMES_USED_BY_SEED = ["Julie", "Marc", "Camille", "Yann", "Nathan"];

/** Effectif d'une équipe tel que le seed le crée : personnes + comptes liés à une fiche. */
function teamSize(deptKey: string) {
  const people = DEMO_PEOPLE.filter((p) => p.departmentKeys.includes(deptKey)).length;
  const linkedEmails = new Set(
    DEMO_USERS.filter((u) => u.linkedMemberDepartmentKey === deptKey).map((u) => u.email)
  );
  return people + linkedEmails.size;
}

describe("Jeu de données de démo", () => {
  it("garde chaque équipe entre 5 et 10 personnes", () => {
    for (const d of DEMO_DEPARTMENTS) {
      const size = teamSize(d.key);
      expect(size, d.name).toBeGreaterThanOrEqual(5);
      expect(size, d.name).toBeLessThanOrEqual(10);
    }
  });

  it("donne un prénom unique à chaque personne et chaque compte", () => {
    const accountFirstNames = [...new Set(DEMO_USERS.map((u) => u.email))].map((email) => {
      const name = DEMO_USERS.find((u) => u.email === email)!.name.replace(/^Pasteur /, "");
      return name.split(" ")[0];
    });
    const all = [...DEMO_PEOPLE.map((p) => p.firstName), ...accountFirstNames, ...NAMES_USED_BY_SEED];
    expect(new Set(all).size).toBe(all.length);
  });

  it("ne crée que des comptes au domaine réservé demo.invalid, jamais de Super Admin", () => {
    for (const u of DEMO_USERS) {
      expect(u.email.endsWith(`@${DEMO_EMAIL_DOMAIN}`)).toBe(true);
      expect(u.role).not.toBe("SUPER_ADMIN");
    }
  });

  it("propose un compte existant pour chaque profil de l'écran de connexion", () => {
    for (const key of DEMO_PROFILE_KEYS) {
      expect(DEMO_USERS.some((u) => u.key === key)).toBe(true);
    }
  });

  it("référence des départements et ministères qui existent", () => {
    const deptKeys = new Set(DEMO_DEPARTMENTS.map((d) => d.key));
    const ministryKeys = new Set(DEMO_MINISTRIES.map((m) => m.key));
    for (const d of DEMO_DEPARTMENTS) expect(ministryKeys.has(d.ministryKey)).toBe(true);
    for (const u of DEMO_USERS) {
      for (const k of [...(u.departmentKeys ?? []), u.linkedMemberDepartmentKey].filter(Boolean)) {
        expect(deptKeys.has(k!)).toBe(true);
      }
      if (u.ministryKey) expect(ministryKeys.has(u.ministryKey)).toBe(true);
    }
  });
});
