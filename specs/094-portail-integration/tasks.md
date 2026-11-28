# Tâches — Portail d'accueil des nouveaux arrivants (094)

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : En cours

## Prérequis

- [x] Branche de base : `feat/portail-integration` (sous-PR vers elle, une seule PR finale vers `main`)

## PR 1 — Extraction du moteur de pages (`feat/portail-moteur`)

- [x] **T1** — `site-schemas`, `rich-text`, `contrast` vers `src/lib/site-engine/` ; réexports inchangés par `@/modules/ticketing/schemas`.
- [x] **T2** — Traitement d'image (`processImage`, `sniffSvg`, `assertSafeSvg`, `decodeBase64Image`, limites) vers `src/lib/site-engine/images.ts`.
- [x] **T3** — Rendu `app/site/_components/` vers `src/components/site/`.
- [x] **T4** — `SiteFields`, `SitePagesEditor`, `SitePreviewDialog`, champs de thème vers `src/components/site-editor/`.
- [x] **T5** — Tests existants verts sans changement de fond ; aucun changement visible.

## PR 2 — Variantes de mise en page (`feat/portail-variantes`)

- [x] **T6** — Bandeau aligné et mot mis en évidence, bloc `heading`, bandeau horizontal.
- [x] **T7** — Cartes cliquables et variantes, blocs `schedule` et `links`.
- [x] **T8** — Sections à deux colonnes et page large, animations, éditeur (limites par usage reportées avec T11 : rien ne les demande avant le portail).
- [x] **T9** — Documents existants inchangés ; tests et contraste.

## PR 3 — Portail et prise de contact (`feat/portail-accueil`)

- [x] **T10** — Migration additive : `ChurchPortal`, `ChurchPortalAsset`, consentement, texte
      d'information, intention, réglage, statut `ACCOMPANIED`.
- [x] **T11** — Moteur : `channel`, destination `journey`, `hidden`, second bouton, duplication, limites par usage.
- [x] **T12** — Module `portal` : manifeste, `portal:publish`, gardes, schémas, services, API.
- [x] **T13** — `/bienvenue/[slug]`, écran d'administration, QR code, navigation.
- [x] **T14** — `/rejoindre` : consentement, information, intentions ; machine à états et écrans.
- [x] **T15** — Assistant virtuel, guide utilisateur, documentation, `CLAUDE.md`, tests, sécurité.

## PR 4 — Guide du conseiller (`feat/portail-guide`)

- [x] **T16** — Migration, schéma de document, blocs `checklist`, `verse`, `snippet`, `document`.
- [x] **T17** — Gardes, API, dépôt PDF.
- [x] **T18** — Lecture (sommaire, recherche) et édition ; structure initiale.
- [x] **T19** — Fiches, documentation, tests d'étanchéité, revue de sécurité.

## PR 5 — Assistant IA (`feat/portail-mcp`)

- [x] **T20** — Opérations de document partagées.
- [x] **T21** — Outils du portail et du guide, prédicats, libellés, instructions.
- [x] **T22** — Fiches, documentation, tests, revue de sécurité.

## Vérification finale

- [ ] typecheck, lint, lint:boundaries, tests (CI)
- [ ] Critères d'acceptation de `spec.md`
- [ ] Playwright : portail, guide, formulaire (390 px, accessibilité)
- [ ] Déploiement en recette depuis `feat/portail-integration`
