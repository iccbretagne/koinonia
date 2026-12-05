# Tâches — Librairie, lot 0 (socle)

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : Terminé (lot 0)

> Tâches **ordonnées** et **vérifiables**. Les tâches `[P]` sont parallélisables.
> Lot 0 : aucune migration, aucune route API.

## Prérequis

- [x] Branche de base `feat/librairie` ; sous-branche `feat/librairie-lot0` (PR vers `feat/librairie`)
- [x] Migration Prisma : sans objet

## Tâches

### 1. Module et droits

- [x] **T1** — Manifeste `bookshop` : 5 permissions, `dependsOn`, `routes.authenticated`
      *(fichier : `src/modules/bookshop/manifest.ts`)*
- [x] **T2** — Enregistrer le manifeste *(fichier : `src/lib/manifests.ts`)*
- [x] **T3** [P] — Fonction `LIBRAIRIE` : constante et libellé *(fichier : `src/lib/department-functions.ts`)*
- [x] **T4** — `getBookshopAccess`, `hasBookshopAccess`, `isBookshopVisible`, `requireBookshopPage`
      (Ministre exclu, 404 sans droit) *(fichier : `src/modules/bookshop/auth.ts`)*
- [x] **T5** — `BOOKSHOP_SCREENS` et `bookshopCards` (pur) *(fichier : `src/modules/bookshop/space.ts`)*
- [x] **T6** — Index du module *(fichier : `src/modules/bookshop/index.ts`)*

### 2. Adresses et navigation

- [x] **T7** — Écrans `bookshop` + 9 sous-écrans dans `SCREENS`, `SCREEN_META`, `paths`
      *(fichier : `src/lib/paths.ts`)*
- [x] **T8** — `hasBookshop` dans `NavigationInput` et entrée « Librairie » de Ressources
      *(fichier : `src/lib/navigation.ts`)*
- [x] **T9** — Calcul de `hasBookshop` via `isBookshopVisible` *(fichier : `src/lib/navigation-input.ts`)*

### 3. UI

- [x] **T10** — Accueil à cartes (0 carte → 404, 1 → redirection) *(fichier : `src/app/(auth)/ressources/librairie/page.tsx`)*
- [x] **T11** — Écran d'attente partagé + 9 sous-pages gardées
      *(fichiers : `src/app/(auth)/ressources/librairie/_components/ComingSoon.tsx`, `…/{caisse,catalogue,stock,ventes,reservations,commandes,tresorerie,statistiques,parametres}/page.tsx`)*
- [x] **T12** [P] — Icônes des cartes Librairie *(fichier : `src/components/SpaceHome.tsx`)*
- [x] **T13** [P] — Carte `LIBRAIRIE` dans l'écran des fonctions *(fichier : `src/app/(auth)/admin/departments/functions/DeptFunctionsClient.tsx`)*
- [x] **T14** [P] — Entrée `LIBRAIRIE` de la vue d'ensemble des accès *(fichier : `src/lib/access-overview.ts`)*
- [x] **T15** [P] — Guide par rôle : Librairie pour Admin, Secrétaire, Comptable, et l'équipe *(fichier : `src/components/GuideContent.tsx`)*

### 4. Documentation

- [x] **T16** [P] — ADR-0036 *Proposé* + index *(fichiers : `docs/adr/0036-commandes-entre-eglises.md`, `docs/adr/README.md`)*
- [x] **T17** [P] — Matrice et spécificités Librairie *(fichiers : `CLAUDE.md`, `docs/auth.md`)*

### 5. Tests

- [x] **T18** — `getBookshopAccess` : profils de la spec, Ministre exclu, autre église ignorée
      *(fichier : `src/modules/bookshop/__tests__/auth.test.ts`)*
- [x] **T19** [P] — `bookshopCards` par profil ; cohérence cartes/écrans *(fichier : `src/modules/bookshop/__tests__/space.test.ts`)*
- [x] **T20** [P] — Navigation : « Librairie » dans Ressources selon `hasBookshop` *(fichier : `src/lib/__tests__/navigation*.test.ts`)*
- [x] **T21** — Matrice figée et listes de modules *(fichiers : `src/core/__tests__/permissions.test.ts`, `module-routes*.test.ts`, `proxy-modules.test.ts`)*

## Couverture des critères d'acceptation (lot 0)

| Critère | Tâches |
|---|---|
| Fonction « Librairie » attribuable | T3, T13 |
| Membre / responsable voit l'entrée (bureau et mobile) | T4, T8, T9, T18, T20 |
| Admin / Secrétaire / Comptable la voient sans équipe | T1, T4, T18 |
| Autres rôles : ni navigation, ni ⌘K, adresse → 404 | T4, T10, T11, T18, T20 |
| Ministre du ministère exclu | T4, T18 |
| Cartes selon droits ; une carte → redirection | T5, T10, T19 |
| Retrait du département → perte d'accès | T4 (évalué à chaque requête), T18 |
| Droits évalués dans l'église courante | T4, T18 |
| Module désactivé → rien, adresses 404 | T1, T4, T21 |
| Guide et matrice documentés | T15, T17 |

## Vérification finale

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run lint:boundaries`
- [ ] `npm run test`
- [ ] `npm run openapi` sans changement (aucune route API)
- [ ] Tous les critères d'acceptation du lot 0 satisfaits
- [ ] PR `feat/librairie-lot0` → `feat/librairie`

---

# Tâches — Lot 1 (catalogue, origines, stock)

- **Statut** : En cours · branche `feat/librairie-lot1`

- [x] **L1-1** — Schéma + migration `097_bookshop_catalog` *(`prisma/schema.prisma`, `prisma/migrations/`)*
- [x] **L1-2** — Schémas Zod *(`src/modules/bookshop/schemas.ts`)*
- [x] **L1-3** — `requireBookshop(capacité, churchId)` (404/403) *(`src/modules/bookshop/auth.ts`)*
- [x] **L1-4** — Services catalogue, packs, couverture *(`services/catalog.ts`)*
- [x] **L1-5** — Services origines, boutiques d'éditeurs *(`services/settings.ts`)*
- [x] **L1-6** — Services stock, réceptions, ajustements, inventaire *(`services/stock.ts`)*
- [x] **L1-7** — `safeFetchJson` + recherche ISBN *(`src/lib/safe-fetch.ts`, `services/lookup.ts`)*
- [x] **L1-8** — Routes API + `contract.ts` + manifeste `routes.api` + `npm run openapi`
- [x] **L1-9** — Écrans Catalogue, Stock, Paramètres
- [x] **L1-10** — Tests services, recherche, routes
- [x] **L1-11** — Docs (`docs/auth.md`, `CLAUDE.md`, `docs/database.md`, guide)

Vérification : typecheck, lint, lint:boundaries, test, openapi ; PR → `feat/librairie`.

## Lot 3 — Caisse

- [x] **L3-1** — Schéma + migration `097_bookshop_sales` *(`prisma/schema.prisma`, `prisma/migrations/`)*
- [x] **L3-2** — Schémas Zod vente, session, avoir *(`schemas.ts`)*
- [x] **L3-3** — Répartition pure *(`services/allocation.ts`)*
- [x] **L3-4** — Stock : déduire les ventes *(`services/stock.ts`)*
- [x] **L3-5** — Services sessions, ventes, avoirs *(`services/sales.ts`)*
- [x] **L3-6** — Routes API + contrats + `npm run openapi`
- [x] **L3-7** — Écran Caisse (plein écran, clavier, douchette, changer de vendeur)
- [x] **L3-8** — Écran Ventes (sessions, clôture, validation, avoir)
- [x] **L3-9** — Tests répartition, services, routes
- [x] **L3-10** — Docs (`docs/auth.md`, `CLAUDE.md`, `docs/database.md`, guide)

## Lot 4 — Trésorerie et statistiques

- [x] **L4-1** — Schéma + migration `097_bookshop_treasury` (+ catégories système trésorerie)
- [x] **L4-2** — Schémas Zod reversement, mouvement, lien Metanoia, période *(`schemas.ts`)*
- [x] **L4-3** — Services trésorerie (dû, soldes, journées, CRUD) *(`services/treasury.ts`)*
- [x] **L4-4** — Services statistiques + export XLSX *(`services/stats.ts`)*
- [x] **L4-5** — Reprise dans la trésorerie de l'église *(`treasury/services/reprises.ts`)*
- [x] **L4-6** — Routes API + contrats + `_treasury.ts` + `npm run openapi`
- [x] **L4-7** — Écran Trésorerie
- [x] **L4-8** — Écran Statistiques + rapport A4
- [x] **L4-9** — Tests
- [x] **L4-10** — Docs

Vérification : typecheck, lint, lint:boundaries, test, openapi ; PR → `feat/librairie`.

## Lot 5 — Réservations et vitrine publique

- [x] **L5-1** Schéma + migration `097_bookshop_reservations` (`BookshopReservation`, lignes, `BookshopSettings`) — `prisma/`
- [x] **L5-2** Schémas Zod (réservation comptoir, publique, mise à jour, réglages ; `reservationId` de vente) — `src/modules/bookshop/schemas.ts`
- [x] **L5-3** Service réservations : liste, création, transitions, emails client, équipe prévenue, anonymisation — `services/reservations.ts`
- [x] **L5-4** Remise : `createSale` passe la réservation `SERVED` dans la transaction — `services/sales.ts`
- [x] **L5-5** Vitrine : réglages, catalogue public, couverture publique — `services/storefront.ts`
- [x] **L5-6** Routes + contrats (équipe, réglages, publiques) ; manifeste (`routes.public`, `notificationDomains`) ; `npm run openapi`
- [x] **L5-7** Tâche cron `bookshop-reservations` — `src/app/api/cron/route.ts`
- [x] **L5-8** Écran Réservations + bloc Vitrine ; caisse `?reservation=` — `src/app/(auth)/ressources/librairie/`
- [x] **L5-9** Page publique `/librairie/[churchSlug]` — `src/app/librairie/`
- [x] **L5-10** Tests (services, routes publiques et d'équipe)
- [x] **L5-11** Docs (CLAUDE.md, auth, database, guide) ; manifeste 0.5.0 ; vérification complète

## Lot 6 — Scanner sur téléphone

- [x] **L6-1** Schéma + migration `097_bookshop_baskets` — `prisma/`
- [x] **L6-2** Dépendance `@zxing/library` ; lecteur de codes-barres — `src/lib/barcode-scanner.ts`
- [x] **L6-3** Service paniers (envoi, liste, prise conditionnelle, purge) — `services/baskets.ts`
- [x] **L6-4** Routes + contrats `baskets`, `baskets/[id]/take` ; `npm run openapi`
- [x] **L6-5** Écran `scanner/` (Panier, Stock, Réception) ; `paths.bookshop.scanner`, `BOOKSHOP_SCREENS`
- [x] **L6-6** Caisse : paniers du téléphone (interrogation 3 s, « Prendre »)
- [x] **L6-7** Tests ; docs (CLAUDE.md, auth, database, guide) ; manifeste 0.6.0 ; vérification

## Lot 7 — Partage du catalogue et commandes entre églises

- [x] **L7-1** ADR-0036 accepté ; schéma + migration `097_bookshop_orders`
- [x] **L7-2** Schémas Zod (partage, commande, gestes, seuil)
- [x] **L7-3** Services : partages, catalogue partagé, commandes (deux côtés), vente de commande, anonymisation
- [x] **L7-4** Routes + contrats ; `npm run openapi`
- [x] **L7-5** Écran `commandes/` (Commander, Reçues, Partages) ; seuil dans les réglages
- [x] **L7-6** Tests ; docs (CLAUDE.md, auth, database, guide) ; manifeste 0.7.0 ; vérification

## Lot 2 — Reprise des données d'eLib

- [x] **L2-1** Migration `097_bookshop_import` : état de reprise, noms historiques, âges eLib
- [x] **L2-2** Analyseur du dump, correspondances et contrôles (`services/elib/`, purs)
- [x] **L2-3** Import par remplacement, essai à blanc, bascule (`services/elib/apply.ts`)
- [x] **L2-4** Mode reprise : écritures refusées (gardes partagées, réservation publique), bandeau
- [x] **L2-5** Script `scripts/097-import-elib.ts` + `build:scripts` + runbook
- [x] **L2-6** Tests ; docs (CLAUDE.md, auth, database, guide) ; essai sur l'export réel en local

## Lot 8a — Ergonomie d'une librairie : vue client et vue gestionnaire

- [x] **L8a-1** `requireBookshopPage` → `writable` ; `importBannerText` ; pages combinées à
      `writable` ; caisse et scanner « Indisponible pendant la reprise »
- [x] **L8a-2** `bookCompleteness` (pur) ; `publicStorefront` : résumé, éditeur, ISBN ;
      `firstSaleAt`
- [x] **L8a-3** `BookCover` (vignette sans couverture)
- [x] **L8a-4** Vitrine : en-tête, recherche, pastilles, « Disponibles seulement », Mosaïque /
      Liste, fiche du livre, panier toujours accessible
- [x] **L8a-5** Catalogue : Tableau / Couvertures, filtres catégorie / état / complétude, stock,
      tri, carte mobile compacte
- [x] **L8a-6** [P] Réservations (note) ; caisse (en-tête mobile) ; statistiques (raccourcis)
- [x] **L8a-7** Tests unitaires ; `e2e/librairie.spec.ts` (axe ordinateur et mobile, 404 STAR)
- [x] **L8a-8** Captures ordinateur et 360 px avec la reprise (clair et sombre) ; docs (CLAUDE.md,
      e2e.md ; le guide utilisateur n'a pas encore de page librairie) ; typecheck, lint, lint:boundaries, test
- [x] **L8a-9** Navigation : onglets entre écrans (`BookshopNav`), retour « Librairie » sur ordinateur,
  cartes décrites et « Voir la vitrine » sur l'accueil ; test e2e de navigation
- [x] **L8a-10** Documentation : guide utilisateur (navigation, mode reprise, catalogue, vitrine,
  statistiques ; liste des captures) et fiches de l'assistant `KB-LIB*` (prédicats de capacité,
  sans refus), cas d'évaluation
- [x] **L8a-11** Codes-barres partagés (décision du 2026-12-04) : index simple sur
  `(churchId, code)` (migration `librairie_codes_partages`), avertissement dans la fiche du livre,
  choix du livre à la caisse et au scanner, import eLib : code gardé par chaque livre, signalé
  sans bloquer (`SHARED_CODE`) ; `booksWithCode` (`@/modules/bookshop/schemas`) testé

## Lot 8b — Tableau de bord des statistiques (retour de recette du 2026-12-04)

- [x] **L8b-1** Migration `librairie_tableau_de_bord` : `bookshop_sales.moment`, genre `COUPLE`
- [x] **L8b-2** Schémas : genres et tranches d'eLib, `buyerAgeGroup`, `SERVICE_MOMENTS`,
      `saleInputSchema.moment` ; `sales.ts` enregistre et rend le moment
- [x] **L8b-3** Caisse : « Moment de service » mémorisé sur l'appareil, envoyé avec la vente
- [x] **L8b-4** Reprise eLib : couple/famille, « Enfant / Ado », moment de la vente ou de sa
      session, note sans moment ; tests
- [x] **L8b-5** `stats.ts` : typologie d'âge par tranche d'eLib
- [x] **L8b-6** Service `bookshopDashboard` (faits sans donnée nominative, série de stock,
      historique mensuel), exporté par l'index
- [x] **L8b-7** Calculs purs `_dashboard.ts` et tests (indicateurs, filtres, matrice, CSV,
      évolution, prévision, pouls, stock faible)
- [x] **L8b-8** Tokens `--series-1…8` (clair, sombre) validés ; `Overview`, `Studio`, onglets de
      `StatsClient`
- [x] **L8b-9** Captures ordinateur (clair) et téléphone (sombre) ; e2e (onglets) ; docs
      (CLAUDE.md, guide, fiche de l'assistant) ; typecheck, lint, lint:boundaries, test
- [x] **L8b-10** Décision du 2026-12-04 : les responsables et adjoints de l'équipe Librairie
      tiennent la trésorerie de la librairie (`getBookshopAccess` : `treasury` = permission ou
      `lead`) ; matrice des rôles inchangée ; docs (CLAUDE.md, auth.md, guide)
- [x] **L8b-11** Retour de recette du 2026-12-04 : la caisse propose les moments déjà employés par
      l'église (`usedMoments`, `momentChoices`), pour que « 1er Culte (Principal) » repris d'eLib
      et les ventes saisies dans Koinonia restent dans la même case du tableau de bord

## Lot 8c — Retours de recette du responsable (2026-12-04)

- [x] **L8c-1** Migration `librairie_lots_reception` : `bookshop_receipt_batches`,
      `bookshop_receipts.batchId`
- [x] **L8c-2** Schémas `receiptBatchInputSchema`, `receiptBatchUpdateSchema` ; services
      `createReceiptBatch`, `updateReceiptBatch`, `listReceiptBatches`, `receiptBatchChurchId` ;
      tests
- [x] **L8c-3** Routes `receipt-batches` (+ `[id]`) et contrats ; `npm run openapi`
- [x] **L8c-4** UI Stock › Réceptions : lots, détail, nouveau lot, réceptions sans lot
- [x] **L8c-5** Ventes : `outsideSessionDays`, `listSales({ day })`, `dailySyncOf` ; sélecteur
      par journée, lien Metanoia (fenêtre partagée avec la trésorerie)
- [x] **L8c-6** Thème : libellés (catalogue, vitrine, statistiques, guide, assistant), « Sans
      thème » ; reprise : « Standard »/« Pack » vidés ; tests
- [x] **L8c-7** Reprise : lots d'eLib regroupés ; tests
- [x] **L8c-8** Vitrine : `fewLeft` et « Plus que N » ; test
- [x] **L8c-9** e2e, captures (ordinateur, téléphone), CLAUDE.md ; typecheck, lint,
      lint:boundaries, test

## Lot 8d — La librairie à portée de main (2026-12-05)

- [x] **L8d-1** Service `bookshopHomeSummary` (index) ; tests
- [x] **L8d-2** Carte `BookshopHomeCard` sur l'Accueil (Suspense, mode reprise)
- [x] **L8d-3** Raccourci d'équipe `bookshop` (`home-shortcuts.ts`, `home-teams.ts`) ; tests
- [x] **L8d-4** Recherche : `NavSpace.searchPages`, `visibleBookshopScreens`, entrée de
      navigation ; tests
- [x] **L8d-5** e2e, CLAUDE.md, guide ; typecheck, lint, lint:boundaries, test

## Lot 8e — Série et tome, recherche par titre au scanner (2026-12-05)

- [x] **L8e-1** Schéma `series`/`volume` + migration (reprise des données d'eLib) ; reprise eLib
      (`map.ts`, `apply.ts`) ; tests
- [x] **L8e-2** `bookVolumeLabel`, `bookFullTitle`, `bookMatches`, `bookInput` (`schemas.ts`) ;
      services qui lisent les livres ; contrats + `npm run openapi` ; tests
- [x] **L8e-3** [P] `BookTitle` ; fiche du livre (`BookModal`) ; catalogue
- [x] **L8e-4** [P] Caisse, stock, réservations, commandes, vitrine : `BookTitle`/`bookMatches`
- [x] **L8e-5** [P] Scanner : recherche par titre, série ou auteur
- [x] **L8e-6** Textes : ventes, statistiques, export, emails (`bookFullTitle`)
- [x] **L8e-7** e2e (scanner par titre, tome sur téléphone), CLAUDE.md, guide, assistant ;
      typecheck, lint, lint:boundaries, test

