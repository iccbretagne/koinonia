import { describe, it, expect } from "vitest";
import { isValidPhone, optionalPhoneSchema, requiredPhoneSchema } from "@/lib/phone";

describe("isValidPhone", () => {
  it.each([
    "06 12 34 56 78",
    "0612345678",
    "06.12.34.56.78",
    "(06) 12-34-56-78",
    "+33 6 12 34 56 78",
    "0033 6 12 34 56 78",
    "+225 07 12 34 56 78",
    "00225 07 12 34 56 78",
    "+243 81 234 5678",
    "+44 7911 123456",
    "+1 415 555 2671",
  ])("accepte %s", (v) => expect(isValidPhone(v)).toBe(true));

  it.each(["", "   ", "06 12", "123", "abc", "06 12 34 56 7a", "0612345678901", "+999 123456", "06 12 34 56 78 ext 12"])(
    "refuse « %s »",
    (v) => expect(isValidPhone(v)).toBe(false)
  );
});

describe("schémas Zod", () => {
  it("obligatoire : refuse absent, vide, espaces ou incohérent ; garde la saisie sans espaces autour", () => {
    const schema = requiredPhoneSchema();
    for (const v of [undefined, null, "", "   ", "0600"]) expect(schema.safeParse(v).success).toBe(false);
    expect(schema.parse("  06 12 34 56 78 ")).toBe("06 12 34 56 78");
  });

  it("facultatif : absent reste absent, vide devient null, incohérent refusé", () => {
    const schema = optionalPhoneSchema();
    expect(schema.parse(undefined)).toBeUndefined();
    expect(schema.parse(null)).toBeNull();
    expect(schema.parse("  ")).toBeNull();
    expect(schema.parse("+225 07 12 34 56 78")).toBe("+225 07 12 34 56 78");
    expect(schema.safeParse("0600").success).toBe(false);
  });
});
