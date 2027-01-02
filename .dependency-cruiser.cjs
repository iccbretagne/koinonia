/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    /**
     * Règle 1 — Pas d'import direct entre modules siblings.
     *
     * Chaque module ne peut importer que depuis lui-même, src/core et src/lib.
     * La communication cross-module passe uniquement par l'event bus (src/core/event-bus.ts).
     *
     * Une règle par module — les 11 modules sont couverts : plus explicite, pas de
     * dépendance aux backreferences.
     *
     * Seule exception, nommée : `storage` est l'infrastructure de stockage partagée
     * (ADR-0006), pas un domaine métier. `audio`, `media` et `giving` peuvent l'importer ;
     * `storage` n'importe aucun module.
     */
    {
      name: "no-planning-imports-other-modules",
      severity: "error",
      comment: "Le module planning ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/planning/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!planning/)",
      },
    },
    {
      name: "no-discipleship-imports-other-modules",
      severity: "error",
      comment: "Le module discipleship ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/discipleship/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!discipleship/)",
      },
    },
    {
      name: "no-core-module-imports-other-modules",
      severity: "error",
      comment: "Le module core ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/core/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!core/)",
      },
    },
    {
      name: "no-integration-imports-other-modules",
      severity: "error",
      comment: "Le module integration ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/integration/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!integration/)",
      },
    },
    {
      name: "no-accounting-imports-other-modules",
      severity: "error",
      comment: "Le module accounting ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/accounting/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!accounting/)",
      },
    },
    {
      name: "no-agenda-imports-other-modules",
      severity: "error",
      comment: "Le module agenda ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/agenda/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!agenda/)",
      },
    },
    {
      name: "no-care-imports-other-modules",
      severity: "error",
      comment: "Le module care ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/care/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!care/)",
      },
    },
    {
      name: "no-jobs-imports-other-modules",
      severity: "error",
      comment: "Le module jobs ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/jobs/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!jobs/)",
      },
    },
    {
      name: "no-rooms-imports-other-modules",
      severity: "error",
      comment: "Le module rooms ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/rooms/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!rooms/)",
      },
    },
    {
      name: "no-audio-imports-other-modules",
      severity: "error",
      comment:
        "Le module audio ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006).",
      from: {
        path: "^src/modules/audio/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!audio/|storage/)",
      },
    },
    {
      name: "no-media-imports-other-modules",
      severity: "error",
      comment:
        "Le module media ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006).",
      from: {
        path: "^src/modules/media/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!media/|storage/)",
      },
    },
    {
      name: "no-giving-imports-other-modules",
      severity: "error",
      comment:
        "Le module giving ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006).",
      from: {
        path: "^src/modules/giving/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!giving/|storage/)",
      },
    },
    {
      name: "no-serving-imports-other-modules",
      severity: "error",
      comment:
        "Le module serving ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006). Les gestes sur la fiche STAR (planning) sont injectes par les routes.",
      from: {
        path: "^src/modules/serving/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!serving/|storage/)",
      },
    },
    {
      name: "no-ticketing-imports-other-modules",
      severity: "error",
      comment:
        "Le module ticketing ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006).",
      from: {
        path: "^src/modules/ticketing/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!ticketing/|storage/)",
      },
    },
    {
      name: "no-portal-imports-other-modules",
      severity: "error",
      comment:
        "Le module portal (spec 094, ADR-0034) ne peut importer aucun autre module, sauf storage (infrastructure partagee, ADR-0006). Les demarches sont traduites en liens par src/app.",
      from: {
        path: "^src/modules/portal/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!portal/|storage/)",
      },
    },
    {
      name: "no-forms-imports-other-modules",
      severity: "error",
      comment:
        "Le module forms (spec 079, ADR-0030) n'importe aucun autre module : le rattachement à un événement d'église ou de billetterie est une colonne posée par src/app (ADR-0027).",
      from: {
        path: "^src/modules/forms/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!forms/)",
      },
    },
    {
      name: "no-campaigns-imports-other-modules",
      severity: "error",
      comment:
        "Le module campaigns (spec 090, ADR-0032) n'importe aucun autre module : les routes src/app injectent ce qui touche aux autres domaines.",
      from: {
        path: "^src/modules/campaigns/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!campaigns/)",
      },
    },
    {
      name: "no-treasury-imports-other-modules",
      severity: "error",
      comment:
        "Le module treasury n'importe que accounting (son index, dependsOn) et storage ; la navette est lue sans import (ADR-0027).",
      from: {
        path: "^src/modules/treasury/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!treasury/|storage/|accounting/index)",
      },
    },
    {
      name: "no-finance-delegation-imports-other-modules",
      severity: "error",
      comment:
        "Le module finance-delegation n'importe aucun autre module, et aucun module ne l'importe : les modules financiers passent par src/lib/finance-access.ts (spec 106, ADR-0040).",
      from: {
        path: "^src/modules/finance-delegation/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!finance-delegation/)",
      },
    },
    {
      name: "no-assistant-imports-other-modules",
      severity: "error",
      comment:
        "Le module assistant n'importe aucun autre module : les questions de donnees sont fournies par chaque module et composees dans src/app (spec 075, ADR-0028).",
      from: {
        path: "^src/modules/assistant/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!assistant/)",
      },
    },
    /**
     * storage est l'infrastructure partagee (ADR-0006) : les autres modules
     * l'importent, mais lui-meme ne depend d'aucun module metier.
     */
    {
      name: "no-storage-imports-other-modules",
      severity: "error",
      comment: "Le module storage ne peut pas importer directement depuis un autre module.",
      from: {
        path: "^src/modules/storage/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/modules/(?!storage/)",
      },
    },

    /**
     * Règle 1bis — src/modules/** ne peut pas importer statiquement src/lib/registry.ts.
     *
     * registry.ts est la racine de composition : il importe TOUS les modules pour
     * calculer rolePermissions. Un import statique dans le sens inverse (un module
     * important registry.ts) crée un cycle qui peut provoquer un ReferenceError
     * "Cannot access '<var>' before initialization" (TDZ) non déterministe au build
     * Turbopack — cf. issue #446. Un import dynamique (`await import("@/lib/registry")`,
     * résolu à l'exécution plutôt qu'à l'évaluation du module) est le pattern déjà
     * utilisé dans src/lib/auth.ts et reste autorisé.
     */
    {
      name: "no-modules-static-import-registry",
      severity: "error",
      comment:
        "Un module ne peut pas importer statiquement src/lib/registry.ts (cycle avec la racine de composition) — utiliser un import dynamique si nécessaire.",
      from: {
        path: "^src/modules/",
        pathNot: "/__tests__/",
      },
      to: {
        path: "^src/lib/registry\\.ts$",
        dependencyTypesNot: ["dynamic-import"],
      },
    },

    /**
     * Règle 2 — src/core ne dépend d'aucun module applicatif.
     *
     * Le noyau (ModuleRegistry, EventBus, boot) doit rester indépendant.
     */
    {
      name: "core-no-modules-import",
      severity: "error",
      comment: "src/core/ ne doit pas importer depuis src/modules/.",
      from: {
        path: "^src/core/",
        pathNot: "/__tests__/", // les tests d'intégration peuvent valider la cohérence cross-layer
      },
      to: { path: "^src/modules/" },
    },

    /**
     * Règle 3 — src/app ne peut importer que les points d'entrée publics d'un module.
     *
     * Points d'entrée autorisés :
     *   - {module}/index.ts  — manifest + exports domaine (sans dépendances Node.js/Next.js)
     *   - {module}/auth.ts   — guards d'authentification spécifiques au module
     *     (second point d'entrée séparé pour éviter que next-auth ne pollue le
     *      graphe d'imports du registry lors des tests unitaires)
     */
    {
      name: "app-only-module-public-api",
      severity: "error",
      comment:
        "src/app/ ne peut importer que les points d'entrée publics d'un module (index.ts ou auth.ts).",
      from: { path: "^src/app/" },
      to: {
        path: "^src/modules/[^/]+/",
        pathNot: "^src/modules/[^/]+/(index|auth|schemas)\\.ts$",
      },
    },

    /**
     * Règle 3 bis — les contrats d'API restent purs (ADR-0023) : le générateur OpenAPI et son
     * test les chargent sans Prisma, NextAuth ni S3. Seuls zod, les types de contrat, les enums
     * Prisma générés, les `schemas.ts` purs des modules et d'autres contrats sont permis.
     */
    {
      name: "api-contract-pure",
      severity: "error",
      comment: "Un contract.ts n'importe que zod, @/lib/openapi/contract, les enums Prisma, un schemas.ts de module ou un autre contract.ts.",
      from: { path: "^src/app/api/.+/contract\\.ts$" },
      to: {
        pathNot: [
          "^node_modules/zod/",
          "^src/lib/openapi/contract\\.ts$",
          "^src/generated/prisma/enums\\.ts$",
          "^src/modules/[^/]+/schemas\\.ts$",
          "^src/app/api/.+/contract\\.ts$",
        ],
      },
    },

    /**
     * Règle 4 — le proxy ne dépend que des manifestes (spec 038).
     *
     * `src/proxy.ts` s'exécute avant toute notion d'identité, sur toute requête. Il ne
     * doit importer ni `src/lib/registry.ts` (qui tire les index de modules, donc
     * Prisma/NextAuth/S3 — exactement le couplage qu'ADR-0011 a démonté), ni un module
     * directement (même via `index.ts`/`auth.ts`, eux aussi trop lourds pour tourner sur
     * chaque requête sans base de données). Sont autorisés `src/lib/module-routes.ts`
     * (manifestes seuls) et, depuis la spec 092 (ADR-0033), le registre des écrans
     * `src/lib/paths.ts` et la table des anciennes adresses `src/lib/legacy-paths.ts` — deux
     * fichiers purs, ce que la règle suivante garantit.
     */
    {
      name: "proxy-only-module-routes",
      severity: "error",
      comment:
        "src/proxy.ts ne doit importer ni src/lib/registry.ts ni un module (src/modules/) — seuls les manifestes (src/lib/module-routes.ts) et les registres purs src/lib/paths.ts / src/lib/legacy-paths.ts.",
      from: { path: "^src/proxy\\.ts$" },
      to: { path: "^src/(lib/registry\\.ts$|modules/)" },
    },
    {
      name: "paths-registries-pure",
      severity: "error",
      comment:
        "src/lib/paths.ts et src/lib/legacy-paths.ts (spec 092) restent purs : aucun import de l'application, pour rester lisibles par le proxy, les composants client et les modules.",
      from: { path: "^src/lib/(paths|legacy-paths)\\.ts$" },
      to: { path: "^src/", pathNot: "^src/lib/(paths|legacy-paths)\\.ts$" },
    },
  ],

  options: {
    doNotFollow: {
      path: "node_modules",
    },
    tsConfig: {
      fileName: "tsconfig.json",
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
