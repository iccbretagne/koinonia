import { describe, expect, it } from "vitest";
import lint from "@commitlint/lint";
import load from "@commitlint/load";

// Vérifie la configuration réelle (commitlint.config.mjs), celle du hook commit-msg et de la CI.
async function check(message: string) {
  const config = await load({}, { cwd: process.cwd() });
  const result = await lint(message, config.rules, {
    parserOpts: config.parserPreset?.parserOpts as Record<string, unknown> | undefined,
    defaultIgnores: config.defaultIgnores,
    ignores: config.ignores,
  });
  return {
    valid: result.valid,
    errors: result.errors.map((e) => e.name),
    warnings: result.warnings.map((e) => e.name),
  };
}

describe("commitlint : messages acceptés", () => {
  it.each([
    "feat(planning): échange de service entre deux STAR",
    "fix(proxy): Permissions-Policy autorise la caméra",
    "chore: release v1.58.0",
    "chore(deps): Bump the minor-and-patch group with 5 updates (#871)",
    "chore(deps-dev): Bump vitest from 4.1.0 to 4.1.2",
    "docs(spec): plan 103 validé — décisions et écart",
    "ci: commitlint sur les PR",
    "feat(api)!: suppression de l'ancien format",
    'Revert "feat(bookshop): scanner plein écran"',
    "Merge pull request #868 from iccbretagne/claude/project-thread-63d4la",
    "Merge branch 'main' into feat/x",
  ])("%s", async (message) => {
    expect((await check(message)).errors).toEqual([]);
  });

  it("accepte un corps aux lignes longues (Dependabot) et les pieds de page", async () => {
    const body = `chore(deps): Bump next\n\nBumps [next](https://github.com/vercel/next.js) ${"x".repeat(200)}\n\nCo-authored-by: Claude <noreply@anthropic.com>`;
    expect((await check(body)).valid).toBe(true);
  });
});

describe("commitlint : messages refusés", () => {
  it.each([
    ["mise à jour du planning", "type-empty"],
    ["feat(site) : bouton S'inscrire", "type-empty"],
    ["feature(planning): nouveau", "type-enum"],
    ["Feat(planning): nouveau", "type-case"],
    ["fix(planning):", "subject-empty"],
    ["fix(Planning): casse de la portée", "scope-case"],
  ])("%s", async (message, rule) => {
    const result = await check(message);
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(rule);
  });

  it("signale sans bloquer un titre de plus de 100 caractères", async () => {
    const result = await check(`feat(planning): ${"a".repeat(100)}`);
    expect(result.valid).toBe(true);
    expect(result.warnings).toContain("header-max-length");
  });
});
