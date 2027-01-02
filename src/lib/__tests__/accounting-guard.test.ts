import { describe, expect, it } from "vitest";
import { globSync, readFileSync } from "node:fs";

/**
 * Cliquet (spec 107, ADR-0040) : voir, suivre et traiter la comptabilité peut venir d'une
 * délégation. Un `requireChurchPermission` direct l'ignorerait, et un écran d'une église pilotée
 * répondrait dans l'église courante : ces trois permissions passent par `requireAccountingAccess`.
 * `isTreasuryVisible`/`getShuttleAccess` ont leurs propres gardes.
 */
const ALLOWED = ["src/modules/accounting/auth.ts"];
const DIRECT = /require(?:Current)?ChurchPermission\(\s*"accounting:(?:view|stats|manage)"/;

describe("garde comptable unique", () => {
  it("aucun contrôle direct de accounting:view, stats ou manage", () => {
    const files = globSync("src/{app,modules}/**/*.{ts,tsx}").filter((f) => !f.includes("__tests__") && !f.endsWith(".test.ts"));
    expect(files.length).toBeGreaterThan(500);
    const offenders = files.filter((f) => !ALLOWED.includes(f) && DIRECT.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });
});
