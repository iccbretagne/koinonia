import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_SERVING_FORM } from "../default-form";
import { allQuestions, definitionErrors, servingFormDefinitionSchema } from "../../form-schema";

/**
 * Le formulaire par défaut (version 0) est FIGÉ : les candidatures reçues avant la spec 103 et
 * celles des églises qui n'ont rien modifié s'affichent avec lui. Si ce test échoue, ne mettez pas
 * l'empreinte à jour : annulez la modification de `default-form.ts`.
 */
const FROZEN_HASH = "59a8b1028188f7570f3493ed1249f365ba0934f06a6e0e6c8a74496ceb64f583";

describe("DEFAULT_SERVING_FORM", () => {
  it("est figé", () => {
    const hash = createHash("sha256").update(JSON.stringify(DEFAULT_SERVING_FORM)).digest("hex");
    expect(hash).toBe(FROZEN_HASH);
  });

  it("est une définition valide (forme et règles structurelles)", () => {
    expect(servingFormDefinitionSchema.parse(DEFAULT_SERVING_FORM)).toEqual(DEFAULT_SERVING_FORM);
    expect(definitionErrors(DEFAULT_SERVING_FORM)).toEqual([]);
  });

  it("la reprise SQL de la migration emploie exactement ses clés (photo exclue)", () => {
    const dir = join(process.cwd(), "prisma/migrations");
    const migration = readdirSync(dir).find((d) => d.endsWith("_103_candidatures_formulaire_parametrable"));
    expect(migration).toBeTruthy();
    const sql = readFileSync(join(dir, migration!, "migration.sql"), "utf8");
    const update = sql.slice(sql.indexOf("UPDATE `serving_applications` SET `answers`"), sql.indexOf("ALTER TABLE `serving_applications` MODIFY `answers`"));
    const parts = new Set(["street", "postalCode", "city", "country"]);
    const keys = [...update.matchAll(/'"([A-Za-z]+)":/g)].map((m) => m[1]).filter((k) => !parts.has(k));
    const expected = allQuestions(DEFAULT_SERVING_FORM)
      .filter((q) => q.type !== "PHOTO")
      .map((q) => q.key);
    expect(keys).toEqual(expected);
  });
});
