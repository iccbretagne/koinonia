# Tâches — Modifier une demande comptable en attente

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : Terminé

> Tâches **ordonnées** et **vérifiables**. Chacune est atomique et suit les dépendances
> naturelles : migration → services → API → UI → tests. Les tâches `[P]` sont parallélisables.

## Prérequis

- [x] Branche créée : `feat/modifier-demande-comptable`
- [x] Migration Prisma générée

## Tâches

### 1. Données & migration

- [x] **T1** — Champ `editedAt DateTime?` sur `FinancialRequest` + migration *(fichiers : `prisma/schema.prisma`, `prisma/migrations/…`)*

### 2. Logique métier (services)

- [x] **T2** — `editRequest` : demandeur, `SUBMITTED`, navette verrouillée, département de l'église, série, complément, prise conditionnelle, `editedAt`, `logAudit` avant/après ; export par l'index *(fichiers : `src/modules/accounting/services/requests.ts`, `src/modules/accounting/index.ts`)*
- [x] **T3** [P] — `notifyAccountingNewRequest(…, { edited })` + `buildAccountingNewRequestEmail({ edited })` *(fichiers : `src/modules/accounting/services/requests.ts`, `src/lib/email.ts`)*

### 3. API (route handlers)

- [x] **T4** — Action `edit` dans `patchSchema` et le contrat ; la route délègue à `editRequest` puis notifie la compta ; `npm run openapi` *(fichiers : `src/app/api/accounting/requests/[id]/{contract,route}.ts`, `docs/openapi.json`)*

### 4. UI

- [x] **T5** — `?modifier=<id>` sur la page « Nouvelle demande » (sa demande, en attente, sinon fiche) *(fichier : `src/app/(auth)/finances/demandes/nouvelle/page.tsx`)*
- [x] **T6** — Mode édition de `NewRequestForm` : préremplissage, `PATCH`, pas de récurrence ni pièces, verrous navette / série / complément *(fichier : `…/nouvelle/NewRequestForm.tsx`)*
- [x] **T7** [P] — Fiche : bouton « Modifier » (demandeur, en attente, hors lecture pastorale) et mention « Modifiée le … » *(fichier : `…/[id]/RequestDetail.tsx`)*
- [x] **T8** [P] — Guide (« Note de frais ») et fiche assistant `KB-100` *(fichiers : `src/components/GuideContent.tsx`, `src/modules/assistant/knowledge/finances.ts`)*

### 5. Tests

- [x] **T9** — Tests du service `editRequest` (tous les cas de la stratégie) *(fichier : `src/modules/accounting/services/__tests__/edit-request.test.ts`)*
- [x] **T10** — Tests de la route : délégation et notification *(fichier : `src/app/api/accounting/requests/[id]/__tests__/route.test.ts`)*

## Vérification finale

- [x] `npm run typecheck`
- [x] `npm run lint`
- [x] `npm run lint:boundaries`
- [x] `npm run test`
- [x] `npm run build`
- [x] Critères d'acceptation de la spec vérifiés
- [ ] PR ouverte, CI verte, déploiement en recette
