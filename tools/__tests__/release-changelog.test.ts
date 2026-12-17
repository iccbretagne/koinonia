import { describe, expect, it } from "vitest";
import {
  applyRelease,
  bumpVersion,
  extractUnreleased,
  extractVersionSection,
  releaseNotes,
  stripNotesHeading,
} from "../release/changelog-lib.mjs";

const HEADER = "# Changelog\n\nIntro.\n\n";
const OLD = "## [v1.0.0] - 2026-01-01\n\n### Ajouté\n\n- Première version.\n";

const changelog = (unreleased: string) => `${HEADER}## [Non publié]\n${unreleased}\n${OLD}`;

const GENERATED =
  "## [1.1.0](https://github.com/o/r/compare/v1.0.0...v1.1.0) (2026-12-17)\n\n" +
  "### Ajouté\n\n* **planning:** échange de service ([#1](https://github.com/o/r/issues/1))\n";

describe("extractUnreleased", () => {
  it("renvoie le texte rédigé sous « Non publié »", () => {
    expect(extractUnreleased(changelog("\n### Corrigé\n\n- Un correctif.\n"))).toBe("### Corrigé\n\n- Un correctif.");
  });

  it("renvoie une chaîne vide quand la section est vide", () => {
    expect(extractUnreleased(changelog(""))).toBe("");
  });

  it("refuse un CHANGELOG sans section « Non publié »", () => {
    expect(() => extractUnreleased(`${HEADER}${OLD}`)).toThrow(/Non publié/);
  });
});

describe("releaseNotes", () => {
  it("préfère la section rédigée à la main", () => {
    expect(releaseNotes(changelog("\n- Rédigé.\n"), GENERATED, "1.1.0")).toBe("- Rédigé.");
  });

  it("prend les notes générées, sans leur titre et en puces « - », si « Non publié » est vide", () => {
    expect(releaseNotes(changelog(""), GENERATED, "1.1.0")).toBe(
      "### Ajouté\n\n- **planning:** échange de service ([#1](https://github.com/o/r/issues/1))",
    );
  });

  it("relit la section de la version une fois écrite (notes de la GitHub Release)", () => {
    const released = applyRelease(changelog("\n- Rédigé.\n"), "1.1.0", "2026-12-17", "- Rédigé.");
    expect(releaseNotes(released, GENERATED, "1.1.0")).toBe("- Rédigé.");
  });
});

describe("stripNotesHeading", () => {
  it("retire seulement le premier titre", () => {
    expect(stripNotesHeading("## [1.0.1](x) (d)\n\n### Corrigé\n\n* a\n")).toBe("### Corrigé\n\n- a");
  });
});

describe("applyRelease", () => {
  it("vide « Non publié » et insère la section datée de la version avant les anciennes", () => {
    const result = applyRelease(changelog("\n- Rédigé.\n"), "1.1.0", "2026-12-17", "- Rédigé.");
    expect(result).toBe(`${HEADER}## [Non publié]\n\n## [v1.1.0] - 2026-12-17\n\n- Rédigé.\n\n${OLD}`);
    expect(extractUnreleased(result)).toBe("");
    expect(extractVersionSection(result, "1.1.0")).toBe("- Rédigé.");
    expect(extractVersionSection(result, "1.0.0")).toBe("### Ajouté\n\n- Première version.");
  });

  it("refuse une version déjà présente", () => {
    expect(() => applyRelease(changelog(""), "1.0.0", "2026-12-17", "- x")).toThrow(/existe déjà/);
  });

  it("ne confond pas 1.1.0 avec 1.10.0", () => {
    const c = `${HEADER}## [Non publié]\n\n## [v1.10.0] - 2026-02-01\n\n- x\n`;
    expect(extractVersionSection(c, "1.1.0")).toBeNull();
    expect(() => applyRelease(c, "1.1.0", "2026-12-17", "- y")).not.toThrow();
  });
});

describe("bumpVersion", () => {
  it("met à jour package.json", () => {
    expect(JSON.parse(bumpVersion('{"name":"k","version":"1.0.0"}', "1.1.0")).version).toBe("1.1.0");
  });

  it("met à jour les deux versions de package-lock.json, sans toucher aux dépendances", () => {
    const lock = { name: "k", version: "1.0.0", packages: { "": { version: "1.0.0" }, "node_modules/a": { version: "1.0.0" } } };
    const bumped = JSON.parse(bumpVersion(JSON.stringify(lock), "2.0.0"));
    expect(bumped.version).toBe("2.0.0");
    expect(bumped.packages[""].version).toBe("2.0.0");
    expect(bumped.packages["node_modules/a"].version).toBe("1.0.0");
  });

  it("garde l'indentation de deux espaces et la ligne finale", () => {
    expect(bumpVersion('{"version":"1.0.0"}', "1.0.1")).toBe('{\n  "version": "1.0.1"\n}\n');
  });
});
