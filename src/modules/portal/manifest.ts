import { defineModule } from "@/core/module-registry";

/**
 * Module portal — portail d'accueil public des nouveaux arrivants (spec 094, ADR-0034).
 *
 * Accès :
 *   - public sans compte : `/bienvenue/<adresse>` (dernière version publiée seulement) et ses images
 *   - préparer (brouillon, images, aperçu) : `portal:publish`, et l'équipe de fonction
 *     `INTEGRATION` de l'église (membres, responsables), résolue par `@/modules/portal/auth`
 *   - publier et retirer : `portal:publish` et les responsables de l'équipe `INTEGRATION`
 *
 * Dépendances : core (obligatoire), storage (images). N'importe ni `integration` ni `ticketing` :
 * les démarches du portail sont traduites en liens par `src/app/bienvenue/_journeys.ts`.
 */
export const portalModule = defineModule({
  name: "portal",
  version: "1.0.0",
  dependsOn: ["core", "storage"],

  routes: {
    authenticated: [{ path: "/personnes/portail-accueil" }],
    api: [{ path: "/api/portal" }],
    public: [{ path: "/bienvenue" }, { path: "/api/portal/public" }],
  },

  permissions: {
    // Préparer et publier le portail de son église ; l'équipe d'intégration passe par sa fonction
    // de département, indépendamment de cette permission.
    "portal:publish": ["SUPER_ADMIN", "ADMIN", "SECRETARY"],
  },
});
