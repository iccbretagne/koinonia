// Plugin semantic-release local (voir .releaserc.json) :
// - generateNotes : notes de la version = section « Non publié » du CHANGELOG si elle est
//   rédigée, sinon notes générées depuis les commits (@semantic-release/release-notes-generator) ;
// - prepare : écrit ces notes dans CHANGELOG.md (`## [vX.Y.Z] - date`) et la version dans
//   package.json et package-lock.json. @semantic-release/git committe ensuite ces trois fichiers.
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateNotes as generateCommitNotes } from "@semantic-release/release-notes-generator";
import { applyRelease, bumpVersion, releaseNotes } from "./changelog-lib.mjs";

const read = (cwd, file) => readFile(path.join(cwd, file), "utf8");

export async function generateNotes(pluginConfig, context) {
  const generated = await generateCommitNotes(pluginConfig, context);
  const notes = releaseNotes(await read(context.cwd, "CHANGELOG.md"), generated, context.nextRelease.version);
  if (!notes) throw new Error("Aucune note de version : « Non publié » vide et aucun commit notable.");
  return notes;
}

export async function prepare(pluginConfig, context) {
  const { cwd, nextRelease, logger } = context;
  // Date de la release à l'heure de Paris, comme les sections déjà écrites à la main.
  const date = new Intl.DateTimeFormat("fr-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const changelog = applyRelease(await read(cwd, "CHANGELOG.md"), nextRelease.version, date, nextRelease.notes);
  await writeFile(path.join(cwd, "CHANGELOG.md"), changelog);
  for (const file of ["package.json", "package-lock.json"]) {
    await writeFile(path.join(cwd, file), bumpVersion(await read(cwd, file), nextRelease.version));
  }
  logger.log("CHANGELOG.md, package.json et package-lock.json passés en %s", nextRelease.version);
}
