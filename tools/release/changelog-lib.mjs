// Fonctions pures du traitement du CHANGELOG à la release (sans dépendance, testées par
// tools/__tests__/release-changelog.test.ts). Utilisées par le plugin semantic-release voisin.

export const UNRELEASED_HEADING = "## [Non publié]";

/** Position de la section « Non publié » : début du titre, début et fin de son contenu. */
function locateUnreleased(changelog) {
  const start = changelog.indexOf(`${UNRELEASED_HEADING}\n`);
  if (start === -1) {
    throw new Error(`CHANGELOG.md : section « ${UNRELEASED_HEADING} » introuvable.`);
  }
  const bodyStart = start + UNRELEASED_HEADING.length + 1;
  const next = changelog.slice(bodyStart).search(/^## \[/m);
  const bodyEnd = next === -1 ? changelog.length : bodyStart + next;
  return { start, bodyStart, bodyEnd };
}

/** Contenu rédigé à la main sous « ## [Non publié] », sans les lignes vides autour ("" si vide). */
export function extractUnreleased(changelog) {
  const { bodyStart, bodyEnd } = locateUnreleased(changelog);
  return changelog.slice(bodyStart, bodyEnd).trim();
}

const versionHeading = (version) => new RegExp(`^## \\[v${version.replaceAll(".", "\\.")}\\][^\\n]*\\n`, "m");

/** Contenu de la section `## [vX.Y.Z]` déjà écrite (null si absente). */
export function extractVersionSection(changelog, version) {
  const match = versionHeading(version).exec(changelog);
  if (!match) return null;
  const bodyStart = match.index + match[0].length;
  const next = changelog.slice(bodyStart).search(/^## \[/m);
  return changelog.slice(bodyStart, next === -1 ? undefined : bodyStart + next).trim();
}

/**
 * Notes générées depuis les commits, sans leur premier titre (« ## [1.2.0](lien) (date) ») :
 * le titre de la version est posé par `applyRelease`, à la forme attendue du CHANGELOG.
 */
export function stripNotesHeading(notes) {
  return notes
    .replace(/^\s*#{1,3} [^\n]*\n/, "")
    .replace(/^\* /gm, "- ") // puces du CHANGELOG (Keep a Changelog)
    .trim();
}

/**
 * Notes de la version : la section « Non publié » si elle est rédigée, sinon les notes
 * générées depuis les commits. semantic-release relance la génération des notes après
 * `prepare` (pour la GitHub Release) : la section de la version, déjà écrite, fait alors foi.
 */
export function releaseNotes(changelog, generatedNotes, version) {
  return (
    extractVersionSection(changelog, version) ??
    (extractUnreleased(changelog) || stripNotesHeading(generatedNotes))
  );
}

/**
 * CHANGELOG après la release : « Non publié » vidée, suivie de la section `## [vX.Y.Z] - date`
 * qui reçoit les notes. Le reste du fichier est inchangé.
 */
export function applyRelease(changelog, version, date, notes) {
  if (versionHeading(version).test(changelog)) {
    throw new Error(`CHANGELOG.md : la section « ## [v${version}] » existe déjà.`);
  }
  const { start, bodyEnd } = locateUnreleased(changelog);
  const section = `## [v${version}] - ${date}\n\n${notes.trim()}\n\n`;
  return `${changelog.slice(0, start)}${UNRELEASED_HEADING}\n\n${section}${changelog.slice(bodyEnd)}`;
}

/** package.json ou package-lock.json (texte JSON) avec la nouvelle version, indentation gardée. */
export function bumpVersion(json, version) {
  const data = JSON.parse(json);
  data.version = version;
  if (data.packages?.[""]) data.packages[""].version = version;
  return `${JSON.stringify(data, null, 2)}\n`;
}
