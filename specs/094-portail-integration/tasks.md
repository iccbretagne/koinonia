# Tâches — Portail d'accueil des nouveaux arrivants (094)

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : En cours

## Prérequis

- [x] Branche de base : `feat/portail-integration` (sous-PR vers elle, une seule PR finale vers `main`)

## PR 1 — Extraction du moteur de pages (`feat/portail-moteur`)

- [ ] **T1** — `site-schemas`, `rich-text`, `contrast` vers `src/lib/site-engine/` ; réexports inchangés par `@/modules/ticketing/schemas`.
- [ ] **T2** — Traitement d'image (`processImage`, `sniffSvg`, `assertSafeSvg`, `decodeBase64Image`, limites) vers `src/lib/site-engine/images.ts`.
- [ ] **T3** — Rendu `app/site/_components/` vers `src/components/site/`.
- [ ] **T4** — `SiteFields`, `SitePagesEditor`, `SitePreviewDialog`, champs de thème vers `src/components/site-editor/`.
- [ ] **T5** — Tests existants verts sans changement de fond ; aucun changement visible.

## PR 2 — Portail (`feat/portail-accueil`)

- [ ] **T6** — Migration additive : `ChurchPortal`, `ChurchPortalAsset`, `dataConsentAt`, `privacyNotice`.
- [ ] **T7** — Moteur : bloc `channel`, destination `journey`, `hidden`, second bouton du bandeau, duplication ; un schéma de document par usage.
- [ ] **T8** — Module `portal` : manifeste, permission `portal:publish`, gardes, schémas, services, frontières.
- [ ] **T9** — API `/api/portal/*` et contrats ; OpenAPI.
- [ ] **T10** — Page publique `/bienvenue/[slug]` et traduction des démarches.
- [ ] **T11** — Écran `/personnes/portail-accueil` (Contenu, Diffusion, QR code), navigation, `paths`, `page-gates`.
- [ ] **T12** — Consentement et information sur `/rejoindre` ; texte propre à l'église dans les paramètres d'intégration.
- [ ] **T13** — Fiches de l'assistant, guide, documentation, `CLAUDE.md`.
- [ ] **T14** — Tests unitaires, Playwright (parcours, accessibilité, 390 px).
- [ ] **T15** — Revue de sécurité.

## PR 3 — Assistant IA (`feat/portail-mcp`)

- [ ] **T16** — Opérations de document partagées (`api/mcp/_actions/document-ops.ts`).
- [ ] **T17** — Outils du portail (lecture, actions aperçu puis confirmation), prédicats, libellés, instructions.
- [ ] **T18** — Fiche assistant, documentation, tests, revue de sécurité.

## Vérification finale

- [ ] typecheck, lint, lint:boundaries, tests (CI)
- [ ] Critères d'acceptation de `spec.md`
- [ ] Déploiement en recette depuis `feat/portail-integration`
