import { describe, it, expect } from "vitest";
import { isDemoAccountEmail, isDemoLoginEnabled } from "@/lib/demo-mode";

describe("isDemoLoginEnabled — garde de l'écran « Entrer en tant que… »", () => {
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
