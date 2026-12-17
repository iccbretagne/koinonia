// Règles des messages de commit (Conventional Commits), vérifiées par le hook `commit-msg`
// (husky) et par le job `commitlint` de la CI sur chaque commit et sur le titre de chaque PR.
// Le type décide de la prochaine version calculée par semantic-release (tools/release/) :
// feat → mineure ; fix, perf, chore(deps) → correctif ; `!` ou `BREAKING CHANGE:` → majeure.
// Voir CONTRIBUTING.md § 6.

export const TYPES = [
  "feat", // fonctionnalité visible → version mineure
  "fix", // correction de bug → correctif
  "perf", // performance → correctif
  "refactor", // restructuration sans changement de comportement
  "docs", // documentation, specs, ADR
  "test", // tests seuls
  "build", // build, bundling, dépendances hors Dependabot
  "ci", // workflows GitHub Actions
  "chore", // maintenance, release (`chore: release vX.Y.Z`), dépendances (`chore(deps)` → correctif)
  "style", // mise en forme sans effet
  "revert", // annulation d'un commit
];

const config = {
  extends: ["@commitlint/config-conventional"],
  rules: {
    "type-enum": [2, "always", TYPES],
    // Portée en minuscules, comme dans l'historique (`planning`, `deps-dev`, `site`…).
    "scope-case": [2, "always", "lower-case"],
    // Sujets en français (accents, sigles, noms propres) et PR Dependabot (« Bump … ») :
    // la casse n'est pas imposée.
    "subject-case": [0],
    // Corps des commits Dependabot (tableaux, liens) : lignes longues admises.
    "body-max-line-length": [0],
    "footer-max-line-length": [0],
    // Titre court recommandé, mais un dépassement ne bloque pas.
    "header-max-length": [1, "always", 100],
  },
};

export default config;
