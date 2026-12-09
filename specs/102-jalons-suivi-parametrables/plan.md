# Plan — spec 102

- **Données** : `journey_milestones` (église, libellé, description, position, `editors` JSON,
  `minSteps`, `archivedAt`), `journey_milestone_steps`, `journey_progress` (`key` = étape ou jalon,
  unicité `[journeyId, key]`). Migration `20261215090000_102_jalons_suivi_parametrables` : tables,
  jeu par défaut à identifiants déterministes (MD5 de l'église), reprise des dates par `UNION ALL`
  (MariaDB sans `LATERAL`). Colonnes de `person_journeys` conservées, plus écrites.
- **Règles pures** (`@/modules/integration/schemas`) : `milestoneState`, `journeyScore`,
  `milestoneChipLabel`, `canEditMilestone`, `editableMilestoneIds`, `milestoneStats`,
  `journeyCohorts`, schémas Zod `journeyMilestonesSchema` / `journeyProgressSchema`.
- **Services** (`services/journey-milestones.ts`) : `ensureJourneyMilestones`,
  `getJourneyMilestoneConfig`, `listJourneyMilestones`, `saveJourneyMilestones` (409 sur
  suppression d'un élément coché), `setJourneyProgress`, `journeyStats`.
- **Droits** : `getJourneyRoles` (`@/modules/integration/auth`) + référent (`isJourneyReferent`) ;
  réglages par `requireIntegrationSettingsAccess`.
- **API** : `GET/PUT /api/integration/journey-milestones`, `PUT /api/integration/parcours/[id]/progress` ;
  `PATCH /api/integration/parcours/[id]` ne porte plus que les notes ; la route `…/training` disparaît.
- **Écrans** : `suivi/` (renommage de `parcours/`, redirection `legacy-paths`), `JourneyProgress`
  (carte, pastilles, barre), réglages `MilestonesSettings`, `stats/JourneyStats`, fiche d'accueil,
  statistiques pastorales (lecture si le module `integration` est actif).
