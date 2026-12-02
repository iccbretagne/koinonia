import { defineModule } from "@/core/module-registry";

/**
 * Module media — ex-Mediaflow.
 *
 * Périmètre :
 *   - Galeries photos événements (MediaEvent, MediaPhoto)
 *   - Projets média (MediaProject)
 *   - Fichiers média avec versionnage (MediaFile, MediaFileVersion)
 *   - Commentaires de révision (MediaComment)
 *   - Tokens de partage sans authentification (MediaShareToken)
 *   - Jobs ZIP asynchrones (MediaZipJob)
 *   - Paramètres du module (MediaSettings)
 *
 * Dépendances : core (obligatoire), planning (optionnelle — lien MediaEvent → Event planning)
 */
export const mediaModule = defineModule({
  name: "media",
  version: "1.0.0",
  dependsOn: ["core", "storage"],
  optionalDependencies: ["planning"],

  routes: {
    authenticated: [{ path: "/medias" }],
    api: [
      { path: "/api/media" },
      { path: "/api/media-events" },
      { path: "/api/media-projects" },
      { path: "/api/admin/media" },
    ],
    // Liens de partage par jeton — pas de session requise (galerie, validation, téléchargement).
    public: [
      { path: "/api/media/validate" },
      { path: "/api/media/gallery" },
      { path: "/api/media/download" },
      { path: "/api/media/collection" },
      // Import de photos par ticket (spec 095, ADR-0035) : jeton `kmi_…` en en-tête, sans session.
      { path: "/api/media/import/sign", method: "POST" },
      { path: "/api/media/import/confirm", method: "POST" },
      // Export de photos par ticket (spec 096, ADR-0035) : jeton `kme_…` en en-tête, sans session.
      { path: "/api/media/export/list", method: "POST" },
      { path: "/api/media/export/sign", method: "POST" },
      { path: "/api/media/export/done", method: "POST" },
      // Pages frontend correspondantes (le token authentifie, pas la session).
      { path: "/media/v" },
      { path: "/media/g" },
      { path: "/media/d" },
      { path: "/media/c" },
    ],
  },

  permissions: {
    // Accès en lecture aux galeries et médias
    "media:view":    ["SUPER_ADMIN", "ADMIN", "SECRETARY"],
    // Upload, organisation, création de projets et événements médias
    "media:upload":  ["SUPER_ADMIN", "ADMIN", "SECRETARY"],
    // Validation/rejet des photos et médias
    "media:review":  ["SUPER_ADMIN", "ADMIN"],
    // Administration du module (paramètres, tokens)
    "media:manage":  ["SUPER_ADMIN", "ADMIN"],
  },

  // Domaine de notification (spec 053) : aucun email aujourd'hui (décision sur un fichier
  // déposé — approuvé, refusé, révision demandée — seulement dans l'application) — désactivé
  // par défaut. Domaine découvert en implémentant la spec (absent de la table initiale de
  // `spec.md`, amendé en même temps).
  notificationDomains: [
    {
      key: "media",
      label: "Médias",
      description: "Fichier approuvé, refusé, ou révision demandée sur un projet média.",
      defaultEmail: false,
      visibleWith: ["media:upload", "media:review"],
    },
  ],
});
