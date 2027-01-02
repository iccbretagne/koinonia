import { describe, expect, it } from "vitest";
import { codeSchema, matchingPreset, normalizeCapabilities, presetKeys, updateSchema } from "../schemas";

const caps = [
  { key: "a.read", group: "A", label: "", description: "", level: "read" as const },
  { key: "a.manage", group: "A", label: "", description: "", level: "partial" as const, implies: ["a.read"] },
  { key: "b.write", group: "B", label: "", description: "", level: "full" as const, implies: ["a.manage"] },
];

describe("droits délégués — règles pures", () => {
  it("préréglages cumulés et reconnus, sélection à la carte sinon", () => {
    expect(presetKeys("read", caps)).toEqual(["a.read"]);
    expect(matchingPreset(["a.manage", "a.read"], caps)).toBe("partial");
    expect(matchingPreset(["a.manage"], caps)).toBeNull();
  });
  it("complète les droits supposés et écarte l'inconnu", () => {
    expect(normalizeCapabilities(["b.write", "zzz"], caps)).toEqual(["a.read", "a.manage", "b.write"]);
  });
  it("code saisi : casse, tirets et espaces indifférents", () => {
    expect(codeSchema.parse(" abcd-efgh jkmn ")).toBe("ABCDEFGHJKMN");
    expect(codeSchema.safeParse("ABCD").success).toBe(false);
  });
  it("modification vide ou champ inconnu refusés", () => {
    expect(updateSchema.safeParse({}).success).toBe(false);
    expect(updateSchema.safeParse({ capabilities: ["a"], ownerChurchId: "x" }).success).toBe(false);
  });
});
