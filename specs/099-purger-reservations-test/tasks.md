# Tâches — Billetterie : purger les réservations de test

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : Terminé

> Tâches **ordonnées** et **vérifiables**. Chacune est atomique et suit les dépendances
> naturelles : migration → services → API → UI → tests. Les tâches `[P]` sont parallélisables.

## Prérequis

- [x] Branche créée : `feat/billetterie-purge-test`
- [x] Migration Prisma générée

## Tâches

### 1. Données & migration

- [x] **T1** — `testPurgedAt DateTime?` sur `TicketingEvent` + migration *(fichiers : `prisma/schema.prisma`, `prisma/migrations/…`)*

### 2. Logique métier (services)

- [x] **T2** — `previewTestPurge` / `purgeTestBookings` (comptes, empreinte, verrou, suppressions, compteurs, audit) ; export par l'index *(fichiers : `src/modules/ticketing/services/test-purge.ts`, `src/modules/ticketing/index.ts`)*
- [x] **T3** [P] — Synchronisation : rejet des opérations datées d'avant `testPurgedAt` *(fichier : `src/modules/ticketing/services/sync.ts`)*

### 3. API

- [x] **T4** — `GET`/`POST /api/ticketing/events/[id]/test-purge` + contrat ; `npm run openapi` *(fichiers : `src/app/api/ticketing/events/[id]/test-purge/{route,contract}.ts`, `docs/openapi.json`)*
- [x] **T5** [P] — Action MCP `purge_ticketing_test_bookings_preview/_confirm` *(fichier : `src/app/api/mcp/_actions/ticketing.ts`)*

### 4. UI

- [x] **T6** — Section « Remise à zéro » de l'onglet Paramètres + `TestPurgeDialog` *(fichiers : `src/app/(auth)/evenements/billetterie/[id]/_components/{SettingsTab,TestPurgeDialog}.tsx`)*
- [x] **T7** [P] — Guide et fiche de l'assistant *(fichiers : `src/components/GuideContent.tsx`, `src/modules/assistant/knowledge/…`)*

### 5. Tests

- [x] **T8** — Tests du service *(fichier : `src/modules/ticketing/__tests__/test-purge.test.ts`)*
- [x] **T9** — Test de la synchronisation après purge *(fichier : tests existants de `sync`)*
- [x] **T10** — Tests de la route *(fichier : `src/app/api/ticketing/__tests__/routes.test.ts`)*
- [x] **T11** — Test de l'action MCP *(fichier : tests existants des actions billetterie)*

## Vérification finale

- [x] `npm run typecheck`
- [x] `npm run lint`
- [x] `npm run lint:boundaries`
- [x] `npm run test`
- [x] `npm run build`
- [x] Critères d'acceptation de la spec vérifiés
- [ ] PR ouverte, CI verte, déploiement en recette
