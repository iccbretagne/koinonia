# Tâches — Import de photos piloté par un assistant IA (095)

- **Spec** : `./spec.md` · **Plan** : `./plan.md` · **ADR** : `docs/adr/0035-jeton-delegue-hors-session.md`
- **Statut** : Terminé

> Tâches ordonnées et vérifiables. `[P]` = parallélisable une fois ses dépendances faites.

## Prérequis

- [x] Branche `feat/import-photos-assistant`
- [x] Migration Prisma `095_media_import` générée

## Tâches

### 1. Données & migration

- [x] **T1** — `MediaPhoto.contentHash` + index, enum `MediaImportItemStatus`, modèles
  `MediaImportTicket` / `MediaImportItem` (relations Church, MediaEvent, User ×2), migration
  additive *(`prisma/schema.prisma`, `prisma/migrations/*_095_media_import/`)*

### 2. Socle (gardes, services partagés)

- [x] **T2** — Gardes médias booléennes à session `canMediaView/Upload/Review(session, churchId,
  domain)` ; `requireMedia*Access` réécrites dessus, comportement identique *(`src/lib/auth.ts`)*
- [x] **T3** — Service `storeEventPhoto` (contrôle contenu réel, empreinte, NFC, approbation,
  nettoyage quarantaine) ; route `photos/confirm` de l'écran branchée dessus *(`src/modules/media/services/photo-upload.ts`, `src/app/api/media-events/[id]/photos/confirm/route.ts`)*
- [x] **T4** — Service `createMediaEvent` + `findDuplicateMediaEvents` ; `POST /api/media-events`
  branché dessus *(`src/modules/media/services/events.ts`)*
- [x] **T5** — Service des tickets : création (`kmi_`, empreinte), recherche, état, réservation
  d'élément sous quota, achèvement, révocation, liste, statut, maintenance
  *(`src/modules/media/services/import-tickets.ts`, exports `@/modules/media`)*

### 3. API

- [x] **T6** — Contrôle commun du jeton (débit IP/ticket, Bearer, état, droits réévalués,
  `isMcpEnabled`, connexion non révoquée) *(`src/app/api/media/import/_ticket.ts`)*
- [x] **T7** — `POST /api/media/import/sign` et `/confirm` + `contract.ts` ; déclarées
  `routes.public` (`method: "POST"`) dans le manifeste `media`
- [x] **T8** — `GET /api/media-events/[id]/import-tickets`, `DELETE …/[ticketId]` + contrats
- [x] **T9** — Tâche cron `media-import-maintenance` *(`src/app/api/cron/route.ts`)*

### 4. Assistant IA / MCP

- [x] **T10** — Prédicats `mediaPhotosViewer`, `mediaPhotosUploader`, `mediaPhotosImporter`
  *(`knowledge/types.ts`, `_viewer.ts`)*
- [x] **T11** — Question de données `media.events` (source `media`, `MCP_TOOLS`, fiche `kind: "data"`)
- [x] **T12** — Actions `create_media_events_*`, `media_import_ticket_*`,
  `revoke_media_import_ticket_*`, lecture `media_import_status` ; `ACTION_LABELS`, `MCP_ACTIONS`
  *(`src/app/api/mcp/_actions/media.ts`)*

### 5. Script & UI

- [x] **T13** [P] — Script `public/outils/koinonia-import-photos.ps1` (UTF-8 BOM, CRLF, PS 5.1/7)
- [x] **T14** [P] — Section « Imports par l'assistant » de la page de l'événement (liste, état,
  révocation, lien du script) *(`MediaEventDetail.tsx`, `photos/[id]/page.tsx`)*

### 6. Tests

- [x] **T15** — Gardes, `storeEventPhoto`, route confirm de l'écran, routes à jeton (tous les refus
  du plan), service des tickets (quota, doublons, maintenance), actions MCP, question de données,
  routes de session, test statique du script

### 7. Documentation

- [x] **T16** — CLAUDE.md (mcp, médias), `docs/auth.md`, fiches assistant (KB-111 + nouvelle
  fiche), `GuideContent.tsx`, `docs/deploiement/exploitation.md` (cron), `CHANGELOG.md`,
  `npm run openapi`

## Vérification finale

- [x] `npm run typecheck`
- [x] `npm run lint`
- [x] `npm run lint:boundaries`
- [x] `npm run test`
- [x] `npm run build` (dans la CI)
- [x] Critères d'acceptation de `spec.md` satisfaits
- [x] PR ouverte vers `main` (sans merge), déploiement en recette lancé
