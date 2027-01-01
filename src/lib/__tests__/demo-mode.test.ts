import { describe, it, expect } from "vitest";
import { isDemoAccountEmail, isDemoLoginEnabled } from "@/lib/demo-mode";

describe("isDemoLoginEnabled — garde de l'écran « Voir en tant que… »", () => {
  it("n'est actif que si KOINONIA_DEMO vaut exactement « true »", () => {
    expect(isDemoLoginEnabled({})).toBe(false);
    expect(isDemoLoginEnabled({ KOINONIA_DEMO: "false" })).toBe(false);
    expect(isDemoLoginEnabled({ KOINONIA_DEMO: "1" })).toBe(false);
    expect(isDemoLoginEnabled({ KOINONIA_DEMO: "true" })).toBe(true);
  });
});

describe("isDemoAccountEmail — seul domaine ouvrable", () => {
  it("n'accepte que le domaine réservé demo.invalid", () => {
    expect(isDemoAccountEmail("sarah@demo.invalid")).toBe(true);
    expect(isDemoAccountEmail("SARAH@DEMO.INVALID")).toBe(true);
    expect(isDemoAccountEmail("sarah@gmail.com")).toBe(false);
    expect(isDemoAccountEmail("sarah@demo.invalid.evil.com")).toBe(false);
    expect(isDemoAccountEmail(null)).toBe(false);
  });
});

describe("isDemoOperatorEmail — accès démo", () => {
  const env = { DEMO_OPERATOR_EMAILS: "Ismael@Example.org, autre@example.org" };
  it("ne donne l'accès qu'aux comptes listés, jamais à un compte de démo", async () => {
    const { isDemoOperatorEmail } = await import("@/lib/demo-mode");
    expect(isDemoOperatorEmail("ismael@example.org", env)).toBe(true);
    expect(isDemoOperatorEmail("inconnu@example.org", env)).toBe(false);
    expect(isDemoOperatorEmail("sarah@demo.invalid", { DEMO_OPERATOR_EMAILS: "sarah@demo.invalid" })).toBe(false);
    expect(isDemoOperatorEmail("ismael@example.org", {})).toBe(false);
  });
});
