import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isNotebookCryptoAvailable, open, openOrNull, seal, type SealContext } from "../services/notebook-crypto";

const ctx: SealContext = { churchId: "c1", table: "note", id: "n1", authorId: "u1", field: "body" };
const key = () => randomBytes(32).toString("base64");

describe("notebook-crypto (ADR-0039)", () => {
  const saved = { ...process.env };
  beforeEach(() => {
    process.env.PASTORAL_NOTES_KEY = key();
    delete process.env.PASTORAL_NOTES_PREVIOUS_KEYS;
  });
  afterEach(() => {
    process.env = { ...saved };
  });

  it("chiffre et déchiffre, sans laisser le texte en clair", () => {
    const sealed = seal("Entretien sur le deuil", ctx);
    expect(sealed).toMatch(/^v1\.[0-9a-f]{8}\./);
    expect(sealed).not.toContain("deuil");
    expect(open(sealed, ctx)).toBe("Entretien sur le deuil");
  });

  it("deux chiffrements du même texte diffèrent (IV aléatoire)", () => {
    expect(seal("x", ctx)).not.toBe(seal("x", ctx));
  });

  it("refuse un chiffré recopié sur une autre ligne ou réattribué à un autre auteur", () => {
    const sealed = seal("secret", ctx);
    expect(() => open(sealed, { ...ctx, id: "n2" })).toThrow();
    expect(() => open(sealed, { ...ctx, authorId: "admin" })).toThrow();
    expect(() => open(sealed, { ...ctx, churchId: "c2" })).toThrow();
    expect(() => open(sealed, { ...ctx, field: "prayer" })).toThrow();
    expect(openOrNull(sealed, { ...ctx, authorId: "admin" })).toBeNull();
  });

  it("refuse un chiffré altéré", () => {
    const parts = seal("secret", ctx).split(".");
    parts[4] = Buffer.from("autre texte").toString("base64url");
    expect(() => open(parts.join("."), ctx)).toThrow();
  });

  it("sans clé : indisponible, aucun chiffrement possible, jamais de repli sur AUTH_SECRET", () => {
    delete process.env.PASTORAL_NOTES_KEY;
    process.env.AUTH_SECRET = key();
    expect(isNotebookCryptoAvailable()).toBe(false);
    expect(() => seal("x", ctx)).toThrow();
  });

  it("clé de mauvaise longueur : indisponible", () => {
    process.env.PASTORAL_NOTES_KEY = randomBytes(16).toString("base64");
    expect(isNotebookCryptoAvailable()).toBe(false);
  });

  it("lit encore avec l'ancienne clé après une rotation", () => {
    const old = process.env.PASTORAL_NOTES_KEY!;
    const sealed = seal("avant rotation", ctx);
    process.env.PASTORAL_NOTES_KEY = key();
    expect(() => open(sealed, ctx)).toThrow();
    process.env.PASTORAL_NOTES_PREVIOUS_KEYS = old;
    expect(open(sealed, ctx)).toBe("avant rotation");
  });
});
