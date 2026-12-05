# Plan technique — Librairie, lot 0 (socle)

- **Spec associée** : `./spec.md` (lot 0)
- **Statut** : Validé
- **Mis à jour le** : 2026-12-02

> Ce plan couvre **le lot 0 seulement**. Chaque lot suivant ajoute sa propre section à ce
> fichier au moment de son plan. Il traduit la spec en approche technique conforme à
> `../constitution.md`.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : `src/app/` n'importe que `@/modules/bookshop` (index) et
      `@/modules/bookshop/auth` (gardes) ; `bookshop` n'importe aucun autre module
- [x] **Sécurité** : aucune route API au lot 0. Chaque page est gardée côté serveur par
      `requireBookshopPage(capacité)`, évalué dans l'église courante (`churchId` obligatoire)
- [x] **Permissions** via `rolePermissions` (`@/lib/registry`)
- [x] **Validation** Zod : sans objet (aucune mutation au lot 0)
- [x] **Migration** Prisma : sans objet (`Department.function` est une chaîne libre ; aucune table)
- [x] **Enums** : sans objet
- [x] **UI** : `SpaceHome` (accueil à cartes existant), `PageHeader`, `EmptyState`

## Approche générale

On ajoute un 24ᵉ module, `bookshop`, désactivable par `ENABLED_MODULES`, sur le modèle de
`shuttle` (fonction de département qui confère des droits, ADR-0014) et de l'espace Médias
(accueil à cartes filtré par droits, redirection directe s'il n'y a qu'une carte). Le lot 0 ne
crée **aucune donnée** : il pose les permissions, la fonction `LIBRAIRIE`, la résolution des
droits (une seule fonction, `getBookshopAccess`), l'entrée de navigation et des écrans d'attente
gardés. Les lots suivants remplissent ces écrans sans toucher aux droits.

## Modèle de données

[Aucun changement] — la fonction de département est une valeur de `Department.function`
(`String?`), comme `NAVETTE`.

## Permissions (manifeste `bookshop`)

| Permission | Rôles | Usage (lots suivants) |
|---|---|---|
| `bookshop:view` | SUPER_ADMIN, ADMIN, SECRETARY, ACCOUNTANT | Consulter catalogue, stock, ventes, statistiques |
| `bookshop:sell` | SUPER_ADMIN, ADMIN | Tenir la caisse, prendre une réservation |
| `bookshop:manage` | SUPER_ADMIN, ADMIN | Catalogue, réceptions, ajustements, origines, validation, relecture, partages, commandes reçues |
| `bookshop:treasury` | SUPER_ADMIN, ADMIN, ACCOUNTANT | Reversements, mouvements de caisse, règlements |
| `bookshop:order` | SUPER_ADMIN, ADMIN, SECRETARY | Commander auprès d'une église fournisseur |

Matrice figée (`src/core/__tests__/permissions.test.ts`), tableau de `CLAUDE.md` et
`docs/auth.md` mis à jour dans le même commit (règle 10).

`dependsOn: ["core", "planning"]` (départements et fiches STAR, comme `shuttle`).
`routes.authenticated: [{ path: "/ressources/librairie" }]`. Pas de `routes.api` ni `public` au
lot 0 (ajoutés avec leurs lots ; la vitrine publique au lot 5). Pas de `notificationDomains`
(aucune notification au lot 0).

## Services / logique métier

### `src/modules/bookshop/auth.ts`

```ts
interface BookshopAccess {
  view: boolean; sell: boolean; manage: boolean; treasury: boolean; order: boolean; // capacités effectives
  team: boolean;   // membre (fiche STAR liée) ou responsable/adjoint d'un département LIBRAIRIE
  lead: boolean;   // responsable/adjoint (user_departments) d'un département LIBRAIRIE
}
getBookshopAccess(session, churchId, db?) : Promise<BookshopAccess>
```

Règles (spec, tableau « Utilisateurs concernés ») :
- permissions de rôle dans `churchId` (Super Admin = tout) ;
- `team` : `user_departments` sur un département `LIBRAIRIE` de l'église (→ `lead`), ou fiche
  STAR liée (`memberUserLink`) membre d'un tel département (`memberDepartment`) ;
- **le Ministre du ministère n'est pas compté** (écart volontaire avec `getShuttleAccess`) ;
- capacités : `view = perm.view || team` ; `sell = perm.sell || team` ;
  `manage = perm.manage || lead` ; `treasury = perm.treasury` ; `order = perm.order || team`.

`hasBookshopAccess(access)` = au moins une capacité. `isBookshopVisible(session, churchId)` =
module actif (`registry.has("bookshop")`) et accès ; faux sur erreur (comme `isShuttleVisible`).
`requireBookshopPage(capability)` : `requireAuth` + église courante + capacité, sinon
`notFound()` — la spec exige qu'une adresse sans droit réponde comme inexistante.

### `src/modules/bookshop/space.ts` (pur)

`bookshopCards(access): SpaceCard[]`, ordre fixe :

| Carte | Adresse | Capacité |
|---|---|---|
| Caisse | `paths.bookshop.caisse()` | `sell` |
| Catalogue | `paths.bookshop.catalogue()` | `view` |
| Stock | `paths.bookshop.stock()` | `view` |
| Ventes | `paths.bookshop.ventes()` | `view` |
| Réservations | `paths.bookshop.reservations()` | `sell` |
| Commandes | `paths.bookshop.commandes()` | `manage` ou `order` |
| Trésorerie | `paths.bookshop.tresorerie()` | `treasury` |
| Statistiques | `paths.bookshop.statistiques()` | `view` |
| Paramètres | `paths.bookshop.parametres()` | `manage` |

`BOOKSHOP_SCREENS` associe chaque sous-écran à sa capacité : la page et la carte lisent la même
table, donc une carte affichée ouvre toujours un écran autorisé.

Index : réexporte manifeste, `bookshopCards`, `BOOKSHOP_SCREENS`, type `BookshopAccess`.

## Fonction de département `LIBRAIRIE`

- `DEPT_FN.LIBRAIRIE` + libellé « Librairie » (`src/lib/department-functions.ts`).
- Carte dans `/admin/departments/functions` (`DeptFunctionsClient`), icône 📚, description
  « Tient la librairie : ses membres vendent et réceptionnent, ses responsables gèrent (spec 097).
  Y ajouter quelqu'un lui donne accès à la caisse. »
- `access-overview.ts` : entrée `LIBRAIRIE` (module `bookshop`, `headLabel` pour la gestion).

## UI / navigation

- `paths.ts` : écrans `bookshop` (`/ressources/librairie`) et ses 9 sous-écrans, espace
  `resources`, parent `bookshop` ; constructeurs `paths.bookshop()` et `paths.bookshop.x()`.
- `navigation.ts` : `NavigationInput.hasBookshop` ; `resourcePagesFor` ajoute « Librairie »
  après « Salles ». La barre latérale, le panneau « Plus », le fil d'Ariane et la palette ⌘K en
  découlent (une seule définition).
- `navigation-input.ts` : `hasBookshop = await isBookshopVisible(session, currentChurchId)`.
- `(auth)/ressources/librairie/page.tsx` : `getBookshopAccess` ; aucune carte → `notFound()` ;
  une carte → `redirect` ; sinon `SpaceHome` titre « Librairie ».
- 9 sous-pages minces : `requireBookshopPage(clé)`, puis `PageHeader` + `EmptyState`
  « Cet écran arrive avec le lot N de la librairie » (composant partagé
  `_components/ComingSoon.tsx`).
- `SpaceHome` : icônes des cartes Librairie (lucide `BookOpen`, `ShoppingCart`, `Package`…).
- Guide utilisateur : section Librairie (droits et équipe), dans les guides des rôles concernés.

## ADR

**ADR-0036** « Commandes entre églises : écriture partagée entre deux tenants » rédigé au lot 0
en statut *Proposé* (décisions 3 et 9 de l'étude : octroi dirigé sur le modèle de l'ADR-0010,
objet créé par l'invité et traité par le fournisseur, données personnelles réparties par côté).
Passé *Accepté* au plan du lot 7.

## Décisions & alternatives écartées

- **Choix** : une seule fonction `getBookshopAccess` qui produit des capacités, partagée par la
  navigation, les cartes et les gardes — *Pourquoi* : la carte affichée et la garde de l'écran ne
  peuvent pas diverger.
- **Choix** : sans droit → `notFound()` (404), pas `forbidden()` — *Pourquoi* : exigence de la
  spec (ne pas révéler l'existence de la librairie).
- **Choix** : Admin/Secrétaire/Comptable voient l'entrée même sans département `LIBRAIRIE` —
  *Pourquoi* : spec (contrairement à la navette, qui exige une équipe).
- **Écarté** : compter le Ministre du ministère dans l'équipe (comme `NAVETTE`) — *Raison* : la
  spec l'exclut ; la caisse ne doit s'ouvrir qu'à des personnes nommées dans le département.
- **Écarté** : un 12ᵉ espace de navigation — *Raison* : ADR-0033 (espaces fermés) ; Ressources.
- **Écarté** : une page dynamique unique `[ecran]` pour les écrans d'attente — *Raison* : chaque
  lot remplacera une page concrète ; `paths`/`SCREENS` attendent des écrans nommés.
- **Écarté** : permissions supplémentaires pour l'équipe — *Raison* : ADR-0014, l'équipe est une
  donnée (département), pas un rôle.

## Risques & points d'attention

- **Requêtes par page** : `isBookshopVisible` ajoute 1 à 3 lectures au layout. Même coût que la
  navette ; acceptable.
- Tests énumérant les modules (`permissions.test.ts`, `module-routes*.test.ts`,
  `proxy-modules.test.ts`, `routes-exhaustivite.test.ts`) à mettre à jour.
- Cliquet `no-screen-literals.test.ts` : toutes les adresses via `paths`.
- `moved-admin-guards` sans objet (pages hors `/admin`).

## Stratégie de tests

- `getBookshopAccess` (base simulée) : Admin, Secrétaire, Comptable sans équipe ; membre
  (fiche liée) ; responsable (`user_departments`) ; Ministre du ministère **sans** accès ; STAR,
  Resp. département, Faiseur de Disciples, Reporter, Référent hors équipe sans accès ; rôle dans
  une autre église ignoré ; Super Admin tout.
- `bookshopCards` : cartes exactes par profil (Secrétaire : catalogue, stock, ventes, commandes,
  statistiques ; Comptable : … trésorerie ; membre : caisse, …, commandes) ; chaque carte
  correspond à une capacité de `BOOKSHOP_SCREENS`.
- `isBookshopVisible` faux si module désactivé.
- Navigation : « Librairie » dans Ressources avec `hasBookshop`, absente sinon.
- Matrice de permissions figée ; routes du module (exhaustivité, module désactivé → 404).

---

# Lot 1 — Catalogue, origines et stock

- **Mis à jour le** : 2026-12-02 · **Branche** : `feat/librairie-lot1` (PR vers `feat/librairie`)

## Vérification de conformité (constitution)

- [x] **Frontières** : `bookshop` n'importe aucun autre module ; `src/app` passe par
      `@/modules/bookshop`, `/auth`, `/schemas`
- [x] **Sécurité** : chaque route résout l'église (courante, ou **celle de l'objet** pour une
      route `[id]`) puis la capacité (`requireBookshop(capacité, churchId)`, 404 si aucune
      capacité, 403 si capacité insuffisante) ; débit limité sur les mutations
- [x] **Validation** Zod dans `@/modules/bookshop/schemas`, déclarée dans chaque `contract.ts`
- [x] **Migration** Prisma `097_bookshop_catalog` (aucune donnée existante touchée)
- [x] **Enums** depuis `@/generated/prisma/client`
- [x] **UI** : `DataTable`, `Modal`, `Field`, `Tabs`, `StatusChip`, `EmptyState`, `useToast`

## Modèle de données

| Table | Rôle | Points clés |
|---|---|---|
| `bookshop_origins` | Origines de stock | `name` unique par église, `kind` (`OWN` fonds propre, `CONSIGNMENT` dépôt-vente), `reversePct` (part due à l'origine, 0–100), `priority` (1 = vendue d'abord), `archivedAt` |
| `bookshop_books` | Catalogue | `code` (ISBN/EAN/code interne, **partageable** par plusieurs livres — décision du 2026-12-04), titre, sous-titre, auteur, éditeur, catégorie (texte libre, suggestions = valeurs existantes), `price` Decimal(10,2), `minStock`, `isPack`, `active`, `description`, couverture (`coverKey` + `coverVariants`, WebP réencodé) |
| `bookshop_pack_items` | Composition d'un pack | `(packId, bookId)`, `quantity` ; un pack ne contient pas de pack |
| `bookshop_receipts` | Réceptions | livre, origine, `date`, `quantity` > 0, `unitCost`, `reversePct` **figé** à la réception, note, auteur. **Immuables** : ni modification ni suppression |
| `bookshop_adjustments` | Ajustements | livre, origine, `delta` ≠ 0, `reason` (`DAMAGE`, `LOSS`, `GIFT`, `INVENTORY`, `CORRECTION`), note, `status` (`PENDING`, `APPLIED`, `REJECTED`), déclarant, relecteur, date et note de relecture |
| `bookshop_publisher_sites` | Boutiques d'éditeurs (décision 10) | `publisher` unique par église, `url` https, `engine` (`shopify`), `active` |

**Stock** (calculé à la lecture, jamais stocké) par livre et par origine =
Σ réceptions + Σ ajustements `APPLIED` (− Σ ventes à partir du lot 3, même fonction
`stockLevels`). Un pack n'a pas de stock propre : sa disponibilité est le minimum de ses
composants.

## Droits (capacités du lot 0)

| Geste | Capacité |
|---|---|
| Consulter catalogue, stock, réceptions, ajustements | `view` |
| Réceptionner ; déclarer un ajustement | `sell` (équipe) ou `manage` |
| Ajustement déclaré par `manage` (responsable, Admin) | appliqué d'office |
| Ajustement déclaré par la seule équipe | `PENDING` jusqu'à relecture |
| Relire (appliquer / refuser) un ajustement ; inventaire appliqué d'office | `manage` |
| Catalogue (créer, modifier, retirer, packs, couverture), origines, boutiques d'éditeurs | `manage` |

Un ajustement négatif ne peut pas rendre le stock (livre, origine) négatif, vérifié à
l'application (déclaration **et** relecture).

## API (`/api/bookshop/…`, manifeste `routes.api`)

| Route | Méthodes | Capacité |
|---|---|---|
| `origins` | GET, POST | view / manage |
| `origins/[id]` | PATCH (nom, part, priorité, archivage) | manage |
| `books` | GET (`q`, `active`, `category`), POST | view / manage |
| `books/[id]` | GET, PATCH | view / manage |
| `books/[id]/pack` | PUT (composition) | manage |
| `books/[id]/cover` | GET (image, privée), PUT (fichier multipart ou `{ url }`), DELETE | view / manage |
| `lookup` | GET `?isbn=` ou `?q=` (recherche de fiche) | manage |
| `receipts` | GET (`bookId`), POST | view / sell |
| `adjustments` | GET (`status`), POST | view / sell |
| `adjustments/[id]` | PATCH `{ decision: "apply" \| "reject", note }` | manage |
| `inventory` | POST `{ counts: [{ bookId, originId, counted }] }` → un ajustement `INVENTORY` par écart | sell (en attente) / manage (appliqué) |
| `stock` | GET (`q`, `low`) | view |
| `publisher-sites`, `publisher-sites/[id]` | GET, POST / PATCH, DELETE | manage |

Toute mutation : `logAudit` (avant/après). Aucune notification au lot 1.

## Recherche de fiche par ISBN (décision 10)

`services/lookup.ts`, portage simplifié de `covers/providers.ts` d'eLib : Open Library (fiche
ISBN + couverture), Google Books, boutiques Shopify déclarées (`/search/suggest.json`, puis
`/products/<handle>.json`, code-barres de variante = ISBN). Chaque appel passe par une nouvelle
`safeFetchJson` (`src/lib/safe-fetch.ts`, même garde SSRF que les images, 1 Mo, 10 s) : les
adresses des boutiques sont saisies par l'église. Les suggestions sont **proposées**, jamais
enregistrées d'office ; la couverture retenue est téléchargée par `safeFetchImage`, réencodée
(`processImage`) et stockée (`storeFile`, clé `bookshop/<église>/<livre>`), servie par
`books/[id]/cover` avec droits revérifiés — jamais d'image distante affichée telle quelle.

## UI

- **Catalogue** : recherche, filtres (actifs/retirés, catégorie), tableau ; fiche en modale
  (champs, bouton « Chercher par ISBN » qui préremplit, couverture par fichier ou suggestion,
  composition d'un pack). Lecture seule sans `manage`.
- **Stock** : onglets *Stock* (par livre, détail par origine, repère « stock faible » sous
  `minStock`), *Réceptions* (liste + « Nouvelle réception »), *Ajustements* (déclarer ; file
  « À relire » pour `manage`), *Inventaire* (saisie des quantités comptées, écarts calculés,
  confirmation).
- **Paramètres** : origines (part reversée, priorité, archivage), boutiques d'éditeurs.
- Mobile : tableaux en cartes (`DataTable`), modales en feuille du bas.

## Décisions & alternatives écartées

- **Stock calculé à la lecture** (comme le solde de la navette) — *Pourquoi* : critère « stock =
  réceptions + ajustements − ventes », aucune dérive possible.
- **Part reversée figée sur la réception** — *Pourquoi* : changer la part d'une origine ne
  réécrit pas le passé (eLib `Lot.reversePct`).
- **Catalogue réservé à `manage`** — *Pourquoi* : tableau « Utilisateurs concernés » (le
  catalogue relève des responsables) ; l'équipe réceptionne des livres existants.
- **Écarté** : table de listes déroulantes (`DropdownOption` d'eLib) — catégories et éditeurs
  suggérés depuis les valeurs déjà saisies.
- **Écarté** : afficher les couvertures distantes — fuite de consultation vers des tiers et CSP.

## Tests

Services (base simulée) : stock par livre/origine, pack, ajustement en attente vs appliqué,
refus d'un stock négatif, relecture, inventaire (écarts → ajustements), réception immuable,
part figée ; recherche ISBN (fournisseurs simulés, garde SSRF de `safeFetchJson`) ; routes :
404 sans capacité, 403 capacité insuffisante, église de l'objet, Zod ; contrats et
`openapi.json` ; exhaustivité des routes.

---

# Lot 3 — Caisse

- **Mis à jour le** : 2026-12-02 · **Branche** : `feat/librairie-lot3` (PR vers `feat/librairie`)

## Vérification de conformité (constitution)

- [x] **Frontières** : `bookshop` n'importe aucun autre module (l'événement du culte est lu en
      base, jamais via `planning`)
- [x] **Sécurité** : `requireBookshop` comme au lot 1 ; église de l'objet pour les routes `[id]`
- [x] **Validation** Zod (`schemas.ts`), contrats, `npm run openapi`
- [x] **Migration** additive `097_bookshop_sales`
- [x] **UI** : composants `src/components/ui` ; caisse utilisable au clavier et à la douchette

## Modèle de données

| Table | Rôle | Points clés |
|---|---|---|
| `bookshop_cash_sessions` | Session de caisse | `openingCash`, ouvreur, `eventId` facultatif (événement de l'église), `status` (`OPEN`, `CLOSED`, `VALIDATED`), `openChurchId` **unique** (= `churchId` tant qu'ouverte, sinon `NULL` : une seule session ouverte par église, garanti par la base), clôture (`expectedCash`, `countedCash`, `discrepancy`, `discrepancyReason`, clôtureur), validation (valideur, date) |
| `bookshop_sales` | Vente ou avoir | session, vendeur (`sellerId`, compte connecté), `total`, `idempotencyKey` (unique par église), typologie facultative (`buyerGender`, `buyerAge`, `buyerStar`), `refundOfId` (avoir : renvoie à la vente d'origine), note |
| `bookshop_sale_lines` | Lignes | livre ou pack, `quantity` (négative pour un avoir), `unitPrice`, `discountPct`, `total` |
| `bookshop_sale_allocations` | Répartition | ligne, **livre** (composant pour un pack), origine, `quantity`, `revenue`, `reversePct`, `due` (somme due à l'origine) |
| `bookshop_sale_payments` | Règlements | `method` (`CASH`, `CARD`, `WERO`, `CHECK`, `TRANSFER`, `OTHER`), `amount` (négatif pour un avoir) |

**Stock** = réceptions + ajustements appliqués − Σ `allocations.quantity` (un avoir rend du
stock). `stockLevels` intègre les allocations : le contrôle « jamais négatif » des ajustements
en tient compte.

## Répartition (`services/allocation.ts`, pur)

Pour chaque livre vendu (un pack se décompose en ses livres, son prix réparti au prorata du prix
catalogue des composants par la méthode du plus fort reste, en centimes) : origines par
`priority` croissante ; dans une origine, les **réceptions les plus anciennes d'abord** (la part
`reversePct` est celle de la réception consommée ; au-delà des réceptions — ajustement positif —
la part de la dernière réception, à défaut celle de l'origine). Recette d'une allocation au
prorata des quantités (plus fort reste) ; `due = revenue × reversePct`, arrondi au centime.
Stock insuffisant : vente refusée (409) avec le livre en cause. Tout le calcul se fait sous
verrou `FOR UPDATE` des livres concernés.

## Règles

- **Session** : ouvrir (`sell`), fond de caisse ≥ 0 ; une seule ouverte par église (409 sinon).
  Clôture (`sell`) : espèces comptées, `expectedCash = fond + Σ règlements CASH`, écart ≠ 0 ⇒
  motif obligatoire. Validation de la journée (`manage`) : `CLOSED` → `VALIDATED`.
- **Vente** (`sell`, session ouverte) : lignes (livre ou pack actif, quantité ≥ 1, remise
  0–100 %), règlements dont la somme = total (au centime). Vendeur = compte connecté.
  `idempotencyKey` (UUID du client) : une vente renvoyée rend la vente déjà enregistrée.
- **Immuable** : aucune modification ni suppression. **Avoir** : lignes et quantités à rendre
  (≤ ce qui reste non rendu), stock rendu aux **mêmes** origines et parts que la vente d'origine,
  règlement de remboursement ; dans la session ouverte. Droit : `manage`, ou `sell` si la vente
  d'origine appartient à la session ouverte.
- **Changer de vendeur** (décision du 2026-12-02) : bouton de la caisse → déconnexion puis
  connexion, retour direct à la caisse ; la session reste ouverte.

## API

| Route | Méthodes | Capacité |
|---|---|---|
| `sessions` | GET (liste), POST (ouvrir) | view / sell |
| `sessions/current` | GET (session ouverte + totaux) | view |
| `sessions/[id]` | GET (détail, ventes, totaux par moyen) | view |
| `sessions/[id]/close` | POST `{ countedCash, reason }` | sell |
| `sessions/[id]/validate` | POST | manage |
| `sales` | GET (`sessionId`, `from`, `to`), POST (vente) | view / sell |
| `sales/[id]` | GET | view |
| `sales/[id]/refund` | POST (avoir) | sell (session ouverte) / manage |

## UI

- **Caisse** (`/ressources/librairie/caisse`) : plein écran (couvre la navigation), champ
  « Scanner ou rechercher » toujours prêt (douchette = saisie + Entrée), panier (quantités,
  remise, retrait), total, typologie facultative, encaissement multi-règlements (rendu monnaie
  calculé pour les espèces), raccourcis `F2` recherche, `F9` encaisser, `Échap` vider.
  Sans session ouverte : formulaire d'ouverture. Boutons « Clôturer » et « Changer de vendeur ».
- **Ventes** (`/ressources/librairie/ventes`) : sessions (état, totaux, écart, valider),
  ventes d'une session (vendeur, lignes, règlements), avoir.

## Décisions & alternatives écartées

- **Une session ouverte par église** (colonne unique) — *Pourquoi* : « plusieurs bénévoles dans
  la même session » ; empêche deux caisses parallèles mal clôturées.
- **Pas de lots de stock** (eLib `Lot`) : les réceptions servent de lots pour la part due,
  le stock reste par (livre, origine).
- **Écarté** : annulation de vente — remplacée par l'avoir (spec).
- **Écarté** : `TPE à régulariser` d'eLib — relève de la trésorerie (lot 4).

## Tests

Répartition (priorité, ancienneté, pack au prorata, plus fort reste, stock insuffisant) ;
services : idempotence, somme des règlements, session unique, clôture avec écart et motif,
validation, avoir (quantités restantes, mêmes origines, droits) ; stock déduit des ventes ;
routes (gardes, église de l'objet).

---

# Lot 4 — Trésorerie de la librairie et statistiques

## Vérification de conformité (constitution)

- [x] Migration additive (`097_bookshop_treasury`), aucune donnée existante touchée
- [x] Routes gardées par `requireBookshop` / `requireCurrentBookshop` (`treasury` ou `view`), église de l'objet
- [x] Zod dans `schemas.ts`, contrats `contract.ts`, `npm run openapi`
- [x] Frontières : `bookshop` n'importe jamais `treasury` ; la trésorerie **lit** les tables de la
  librairie (ADR-0027, comme la navette) derrière `registry.has("bookshop")`
- [x] Montants en centimes dans les calculs, `Decimal` en base

## Modèle de données

- **`BookshopSettlement`** (reversement à une origine) : `originId`, `date`, `amount` > 0,
  `method` (`CASH`, `WERO`, `TRANSFER`, `OTHER`), `treasuryAccountId?` (« Payé depuis » un compte
  de trésorerie de l'église ; absent = payé depuis la caisse de la librairie), `note`,
  `createdById`, `deletedAt`/`deletedById` (suppression logique).
- **`BookshopCashMovement`** : `date`, `type` (`REMIT` remise — dépôt en banque ou remise à la
  trésorerie, sort de la librairie ; `TOP_UP` apport), `channel` (`CASH`, `WERO`), `amount` > 0,
  `treasuryAccountId?` (« Remis sur » : la remise entre dans ce compte de l'église), `note`,
  `createdById`, suppression logique.
- **`BookshopDailySync`** (lien Metanoia, repris tel quel d'eLib) : `(churchId, date)` unique,
  `externalRef`, `externalUrl` (https), `note`, `updatedById`.
- Trésorerie : `TreasuryCategorySystem` gagne `BOOKSHOP_IN` (« Librairie », entrée) et
  `BOOKSHOP_OUT` (« Reversements de la librairie », sortie) ; `getSystemCategory` crée une
  catégorie système manquante (églises déjà initialisées).

## Calculs (`services/treasury.ts`)

- **Dû par origine** = Σ `due` des allocations (avoirs déduits) − Σ reversements non supprimés.
- **Solde de la librairie par canal** (espèces, Wero) = Σ règlements de ventes du canal (avoirs
  compris) + Σ écarts de clôture (espèces) + Σ apports − Σ remises − Σ reversements payés depuis
  la caisse sur ce canal. Carte, chèque, virement : encaissés hors librairie, seulement montrés.
- **Journées** : recette par jour et par moyen, avec la référence Metanoia du jour.

## Reprise dans la trésorerie de l'église (ADR-0027)

`src/modules/treasury/services/reprises.ts` lit, si `registry.has("bookshop")` :
- les remises avec `treasuryAccountId` ⇒ **entrée** « Librairie » sur ce compte ;
- les reversements avec `treasuryAccountId` ⇒ **sortie** « Reversements de la librairie ».
Lecture seule, `source: "bookshop"`, lien vers l'écran Trésorerie de la librairie. Le compte est
posé et vérifié par la couche `src/app` (`src/app/api/bookshop/_treasury.ts`) : compte actif de
l'église, `assertTreasuryDateOpen` sur la date (et sur l'ancienne à la suppression) — seulement
si le module `treasury` est actif. Les ventes elles-mêmes ne sont **jamais** reprises
(pas de double comptage : l'argent entre dans la trésorerie quand il y est remis).

## Statistiques (`services/stats.ts`)

Sur une période (défaut : 30 derniers jours) : chiffre d'affaires net, nombre de ventes, panier
moyen ; par jour, par livre (meilleures ventes, quantités et CA), par origine (CA et dû), par
moyen de paiement, par typologie (genre, âge, STAR, « non renseigné ») ; **stock dormant** : en
stock, aucune vente depuis 90 jours. Exports : classeur XLSX (`exceljs`, une feuille par
rubrique) et **rapport A4** : l'écran lui-même imprimé (CSS d'impression existant, A4, navigation
masquée, filtres cachés), sans page dédiée.

## API

| Route | Méthodes | Capacité |
|---|---|---|
| `/api/bookshop/treasury` | GET (synthèse) | `treasury` |
| `/api/bookshop/settlements`, `/[id]` | POST, DELETE | `treasury` |
| `/api/bookshop/cash-movements`, `/[id]` | POST, DELETE | `treasury` |
| `/api/bookshop/daily-sync/[date]` | PUT | `treasury` |
| `/api/bookshop/stats` | GET | `view` |
| `/api/bookshop/stats/export` | GET (XLSX) | `view` |

## UI

- `tresorerie/` : soldes par canal, dû par origine avec « Reverser », mouvements (remise,
  apport), reversements, journées avec lien Metanoia ; « Remis sur » / « Payé depuis » proposés
  seulement si le module trésorerie est actif.
- `statistiques/` : période (`?du=&au=`), indicateurs, tableaux, export XLSX, rapport A4 (impression
  de l'écran).

## Décisions & alternatives écartées

- **Règlements des églises clientes** : reportés au lot 7 (ils naissent des commandes).
- **Ventes non reprises une à une** dans la trésorerie de l'église : on reprend les remises,
  seul moment où l'argent y entre ; reprendre les ventes doublerait les montants.
- Mouvements et reversements **supprimables logiquement** (journalisé, mois clôturé respecté)
  plutôt qu'immuables : c'est le registre de la librairie, pas une pièce de caisse.

## Tests

Calculs purs (dû, soldes), stats (agrégats, dormant), reprises trésorerie (`registry.has`,
catégories), routes (garde, église de l'objet, mois clôturé).

---

# Lot 5 — Réservations et vitrine publique

## Vérification de conformité (constitution)

- [x] Migration additive (`097_bookshop_reservations`), aucune donnée existante touchée
- [x] Routes d'équipe gardées par `requireBookshop` (`sell`, `manage` pour la vitrine), église de
  l'objet ; routes publiques déclarées dans `routes.public` (`/librairie`, `/api/bookshop/public`)
- [x] Public : Turnstile, débit limité, consentement daté, même « page non disponible » pour toute
  raison (église inconnue, vitrine coupée)
- [x] Zod dans `schemas.ts`, contrats, `npm run openapi`
- [x] Aucun nom de client dans une notification ni dans `logAudit` (identifiant et nombre de livres)
- [x] Notifications : domaine `bookshop` (`notificationDomains` du manifeste) pour l'équipe ;
  `sendEmail` direct au client (sans compte, liste blanche)

## Modèle de données

- **`BookshopReservation`** : `source` (`COUNTER` comptoir, `ONLINE` vitrine), `status`
  (`PENDING` en attente, `READY` disponible — client prévenu, `SERVED` remise, `CANCELLED`),
  `customerName`, `email?`, `phone?` (au moins un), `note?`, `consentAt?` (vitrine : obligatoire),
  `readyAt?`, `closedAt?` (remise ou annulation), `saleId?` (unique : la vente de la remise),
  `createdById?`, `anonymizedAt?`.
- **`BookshopReservationLine`** : `bookId`, `quantity` (> 0).
- **`BookshopSettings`** (une ligne par église) : `storefrontEnabled` (coupé par défaut),
  `storefrontIntro?` (texte simple).

## Règles

- **Pas de stock bloqué** : une réservation n'immobilise rien ; l'écran montre si le stock couvre
  chaque ligne (« Disponible » / « À commander »). Comme eLib ; un blocage obligerait à libérer à
  chaque annulation et fausserait l'inventaire.
- **Prévenir** (`READY`) : email au client s'il en a donné un (gabarit simple, nom de l'église,
  livres, sans lien) ; sinon l'équipe l'appelle (téléphone affiché). Repasser en attente est permis.
- **Remise** : « Remettre à la caisse » ouvre la caisse avec le panier de la réservation ; la vente
  porte `reservationId` et la passe `SERVED` (`saleId`, `closedAt`) **dans la même transaction**,
  par prise conditionnelle (déjà servie ou annulée ⇒ 409, rien n'est vendu).
- **Vitrine** `/librairie/<slug>` : catalogue actif (titre, auteur, prix, couverture, « disponible »
  ou « sur commande », jamais de quantité), panier, formulaire (nom, email obligatoire, téléphone
  facultatif, note), information sur les données (365 jours après clôture) et **case de
  consentement obligatoire**. Turnstile, 5 réservations par heure et par adresse IP, 20 livres au
  plus. L'équipe est prévenue (domaine `bookshop`, sans nom) ; le client reçoit un accusé.
- **Couvertures publiques** : `GET /api/bookshop/public/<slug>/covers/<bookId>` seulement si la
  vitrine est active et le livre actif.
- **Anonymisation** : tâche cron `bookshop-reservations` quotidienne : réservations closes depuis
  365 jours ⇒ nom « Client anonymisé », email, téléphone et note effacés, `anonymizedAt`. Le journal
  (`logAudit`) ne contient jamais de nom : il est anonyme par construction.

## API

| Route | Méthodes | Capacité |
|---|---|---|
| `/api/bookshop/reservations` | GET, POST | `sell` |
| `/api/bookshop/reservations/[id]` | GET, PATCH (statut, note, contact) | `sell` |
| `/api/bookshop/settings` | GET, PUT | `manage` |
| `/api/bookshop/public/[churchSlug]/reservations` | POST | public |
| `/api/bookshop/public/[churchSlug]/covers/[bookId]` | GET | public |
| `/api/bookshop/sales` (POST) | `reservationId` facultatif | `sell` |

## UI

- `reservations/` : filtres par état, nouvelle réservation (comptoir), actions Prévenir, Remettre à
  la caisse, Annuler ; bloc « Vitrine publique » (`manage`) : interrupteur, texte, adresse à copier.
- Caisse : `?reservation=<id>` charge le panier et l'indique en tête.
- `/librairie/[churchSlug]` : page publique (coquille `PublicShell`).

## Décisions & alternatives écartées

- Réservation **sans blocage de stock** (voir Règles).
- **Email obligatoire en ligne** : c'est le seul canal pour prévenir sans compte ; au comptoir, un
  téléphone suffit.
- Anonymiser plutôt que supprimer : les volumes restent dans les statistiques.

## Tests

Services (transitions, prise conditionnelle à la remise, anonymisation, destinataires), route
publique (Turnstile, consentement, vitrine coupée ⇒ 404, débit), routes d'équipe (gardes).

---

# Lot 6 — Scanner sur téléphone

## Vérification de conformité (constitution)

- [x] Migration additive (`097_bookshop_baskets`)
- [x] Routes gardées par `requireBookshop` (`sell`), église de l'objet ; aucun accès hors session
- [x] Écran déclaré (`BOOKSHOP_SCREENS`, `paths.bookshop.scanner`) sous le préfixe existant
- [x] Réception par la route existante (`POST /api/bookshop/receipts`, règles du lot 1 inchangées)

## Approche

Pas d'appairage d'appareil comme dans eLib : le téléphone est **connecté au compte** du bénévole
(application installée), qui scanne sous son nom. Écran `scanner/` à trois modes :

- **Panier** : chaque code lu ajoute le livre (ou +1) ; « Envoyer à la caisse » enregistre un
  **panier envoyé** en base (survit à un redémarrage). La caisse interroge toutes les 3 s les
  paniers en attente de l'église, les montre (« Paniers du téléphone ») et « Prendre » charge le
  panier et le marque pris, par **prise conditionnelle** (deux caisses ne prennent pas le même).
- **Stock** : le livre lu, son stock total et par origine, son prix.
- **Réception** : le livre lu, origine, quantité ⇒ `POST /api/bookshop/receipts` (l'équipe déclare,
  un responsable relit — inchangé).

## Modèle de données

- **`BookshopBasket`** : `churchId`, `createdById`, `lines` (JSON `[{ bookId, quantity }]`, 100 au
  plus, validé par Zod), `createdAt`, `takenAt?`, `takenById?`. Un panier non pris depuis 24 h
  n'est plus proposé ; il est supprimé après 7 jours par la tâche cron quotidienne de la
  librairie (`bookshop-reservations`, qui anonymise aussi les réservations).

## Lecture des codes

`src/lib/barcode-scanner.ts` : `BarcodeDetector` (EAN-13, EAN-8, UPC-A, Code 128) quand le
navigateur l'a, sinon **`@zxing/library`** (Apache-2.0) chargé à la demande (Safari iOS). Même
anti-rebond que le lecteur de QR de la billetterie. Saisie manuelle du code toujours possible.

## API

| Route | Méthodes | Capacité |
|---|---|---|
| `/api/bookshop/baskets` | GET (en attente, 24 h), POST (envoyer) | `sell` |
| `/api/bookshop/baskets/[id]/take` | POST (prise conditionnelle) | `sell` |

## Décisions & alternatives écartées

- **Pas d'appairage** (jeton d'appareil eLib) : le compte connecté suffit et garde la traçabilité.
- **Interrogation toutes les 3 s** plutôt qu'un canal temps réel : aucune infrastructure nouvelle,
  « quelques secondes » tenues.
- `@zxing/library` plutôt qu'un fichier copié (eLib) : dépendance déclarée, mise à jour par
  Dependabot, chargée seulement sans `BarcodeDetector`.

## Tests

Services (envoi, prise conditionnelle, fenêtre de 24 h, purge), routes (gardes), lecture des codes
(validation EAN, anti-rebond).

---

# Lot 7 — Partage du catalogue et commandes entre églises

## Vérification de conformité (constitution)

- [x] ADR-0036 **accepté** à ce plan (objet à deux églises qui font foi, chacune pour son côté)
- [x] Migration additive (`097_bookshop_orders`) ; `bookshop_sales.sessionId` devient facultatif
  (une remise de commande n'a pas de session de caisse)
- [x] Gardes : côté invité `requireBookshop("order", église invitée de la commande)` + partage
  actif pour créer/envoyer ; côté fournisseur `requireBookshop("manage", église fournisseur de la
  commande)`. Le catalogue partagé est lu sous la garde de l'église **invitée** et du partage :
  aucune évaluation de droits dans l'église fournisseur (non-contamination, ADR-0010)
- [x] Données personnelles par côté : nom complet et téléphone jamais sélectionnés côté
  fournisseur (`label` « Marie D. » seulement)

## Modèle de données

- **`BookshopCatalogShare`** : `supplierChurchId`, `clientChurchId` (unique ensemble),
  `createdById`, `revokedAt?`, `revokedById?`. Redonner un partage révoqué le réactive.
- **`BookshopSettings.lowStockThreshold`** (Int, 3 par défaut) : seuil unique « stock faible ».
- **`BookshopOrder`** : `supplierChurchId`, `clientChurchId`, `status` (`DRAFT`, `SENT`,
  `RECEIVED`, `PREPARING`, `READY`, `DELIVERED`, `SETTLED`, `CANCELLED`), `note`, `createdById`,
  dates de chaque étape, `closedAt`, `saleId` (unique, vente de la remise), `settledMethod`,
  `anonymizedAt`.
- **`BookshopOrderBag`** (sachet) : `fullName`, `phone` (côté invité), `label` (« Marie D. »,
  seul champ lu par le fournisseur), `position`.
- **`BookshopOrderLine`** : `bagId`, `bookId` (livre du fournisseur), `quantity`, `unavailable`.
- **`BookshopSale.clientChurchId?`** : église cliente d'une vente de commande.

## Règles

- Créer, modifier (brouillon seulement) ou envoyer : partage actif, livres actifs du fournisseur.
  Annuler : invité, tant que la commande n'est pas « Prête ».
- Fournisseur : Reçue → En préparation (lignes « Indisponible », quantité par ligne) → Prête
  (notifie l'invité, indisponibilités comprises) → Remise : **une vente** dans l'église
  fournisseur (`createOrderSale`, même allocation et sommes dues que toute vente, idempotente par
  `order:<id>`, sans session, sans règlement) → Réglée : un règlement (moyen) égal au total est
  ajouté à la vente, ce qui l'intègre à la trésorerie de la librairie.
- Révocation du partage : plus de nouvelle commande ni d'envoi ; les commandes envoyées restent
  traitables.
- Disponibilité indicative : `> seuil` disponible, `1..seuil` stock faible, `0` sur commande ;
  jamais la quantité.
- Notifications (domaine `bookshop`, sans nom) : commande envoyée → équipe du fournisseur (à
  défaut Admins) ; partage donné → Admins de l'invité ; prête et remise → auteur et équipe de
  l'invité.
- Purge : commandes closes (Réglée, Annulée) depuis 365 jours anonymisées (nom, téléphone,
  libellé) par la tâche cron quotidienne de la librairie.

## API

| Route | Méthodes | Garde |
|---|---|---|
| `/api/bookshop/shares` | GET, POST (donner) | `manage` (église courante, fournisseur) |
| `/api/bookshop/shares/[id]` | DELETE (retirer) | `manage` (église fournisseur du partage) |
| `/api/bookshop/catalogs` | GET (fournisseurs ouverts à l'église courante) | `order` |
| `/api/bookshop/catalogs/[supplierId]` | GET (catalogue, disponibilité indicative) | `order` + partage actif |
| `/api/bookshop/catalogs/[supplierId]/covers/[bookId]` | GET | `order` + partage actif |
| `/api/bookshop/orders` | GET (mes commandes), POST (brouillon) | `order` |
| `/api/bookshop/orders/[id]` | GET, PUT (brouillon), PATCH (`send`, `cancel`) | `order`, église invitée de la commande |
| `/api/bookshop/orders/incoming` | GET (commandes reçues) | `manage` |
| `/api/bookshop/orders/[id]/supply` | GET, PATCH (`receive`, `prepare`, `unavailable`, `ready`, `deliver`, `settle`) | `manage`, église fournisseur de la commande |

Le seuil se règle avec la vitrine (`PUT /api/bookshop/settings`).

## UI

Écran `commandes/` (lot 0, gardé `manage || order`), en onglets selon les capacités : **Commander**
(`order` : catalogues partagés, composition par sachets, mes commandes), **Reçues** (`manage` :
file, détail, gestes du cycle), **Partages** (`manage` : églises invitées, seuil).

## Décisions & alternatives écartées

- Routes séparées par côté plutôt qu'une garde qui devine le côté : un compte Admin des deux
  églises agit sans ambiguïté, et l'église de chaque côté est lue sur la commande.
- Vente sans session plutôt qu'exiger une caisse ouverte pour remettre une commande : la remise a
  lieu hors des heures de caisse ; le règlement arrive plus tard.
- Pas de copie de la commande dans l'autre église (ADR-0036).

## Tests

Disponibilité indicative ; libellé « Prénom I. » ; cycle et transitions interdites ; partage
révoqué ; données personnelles absentes du côté fournisseur ; remise = vente (allocation, client),
règlement ; gardes des routes (église de chaque côté, non-contamination) ; anonymisation.

---

# Lot 2 — Reprise des données d'eLib

## Source

Export remis par l'équipe eLib le 2026-12-03 : **dump MariaDB/MySQL** (`elib-database.mysql.sql`,
« eLib Database Handover Export », généré depuis `data/elib-store.json`, donc le modèle v2). Une
instruction `INSERT` par ligne avec ses colonnes nommées. C'est ce fichier que lit l'import (pas
de passage par le JSON) ; un analyseur pur le convertit en structure typée.

Volumes du premier export : 3 origines, 98 livres (8 packs), 117 réceptions, 1 ajustement,
0 session, 95 ventes, 124 lignes, 146 allocations, 96 paiements, 0 reversement, 2 mouvements,
22 liens Metanoia, 3 réservations, 1 site d'éditeur, 3 vendeurs ; journal, appareils et demandes
de relecture vides.

## Vérification de conformité (constitution)

- [x] Migration additive (`097_bookshop_import`) : état de reprise sur `bookshop_settings`, noms
  historiques (vendeur, ouverture et clôture de caisse, mouvement), deux tranches d'âge eLib
- [x] Aucune route nouvelle : l'import et la bascule sont un **script d'opérateur**
  (`scripts/097-import-elib.ts`, essai à blanc par défaut), comme la réécriture 092
- [x] Mode reprise appliqué côté serveur sur **toute** écriture de la librairie de l'église
  (gardes partagées des routes `/api/bookshop/*`, réservation publique) : 409
- [x] Aucun compte fictif ; correspondance vendeur → compte donnée à la main (`--seller`)
- [x] Données réelles jamais commitées : tests sur un échantillon synthétique

## Modèle de données

- `BookshopSettings` : `importStatus` (`IMPORTING` = mode reprise, `SWITCHED` = bascule faite,
  absent = librairie jamais reprise), `importedAt`, `importReport` (JSON : résumé du dernier
  contrôle), `switchedAt`, `switchedById`.
- `BookshopSale.sellerName`, `BookshopCashSession.openedByName`/`closedByName`,
  `BookshopCashMovement.createdByName` : prénom historique quand aucun compte ne correspond.
- `BookshopBuyerAge` + `YOUNG_ADULT`, `ADULT` (« Jeune adulte », « Adulte » d'eLib, décision du
  2026-12-03) : repris tels quels, jamais proposés par la caisse.

## Règles

- **Rejouable par remplacement** : chaque passage, dans une transaction, efface les données de
  librairie de l'église puis recrée tout depuis l'export. C'est sûr parce que le mode reprise
  interdit toute saisie dans Koinonia : il n'y a rien d'autre à préserver. Les couvertures déjà
  téléchargées sont rattachées de nouveau (même code et même titre) au lieu d'être refaites.
- **Premier passage** sur une église qui a déjà des données de librairie (recette des lots 1 à
  7) : refusé, sauf `--purge-existing` explicite. Après la bascule : refusé.
- **Essai à blanc** (défaut) : tout l'import et les contrôles s'exécutent dans une transaction
  annulée à la fin ; rien n'est écrit, le rapport est produit.
- **Correspondances** : `owners` → origines (`locale` → `OWN` ; toute autre origine, maison mère comprise, →
  `CONSIGNMENT`) ; `books`/`pack_items` → catalogue (tome ajouté au titre, série en sous-titre
  si vide) ; `lots` → réceptions (part de l'origine si la réception n'en a pas) ;
  `adjustments` → ajustements appliqués ; `sales` → ventes (jour eLib à midi, heure de Paris ;
  idempotence `elib:<id>` ; moment de culte ajouté à la note) ; `sale_lines`, `allocations`
  (**importées telles quelles**, jamais recalculées), `sale_payments` (CB → carte, Espèces,
  Wero, sinon Autre) ; `settlements` ; `cash_movements` (`DEPOSIT` → remise, sinon apport) ;
  `daily_sales_sync` → liens Metanoia ; `reservations` → réservations au comptoir (titre libre
  en note quand le livre n'est pas désigné) ; `publisher_websites` → sites d'éditeurs.
  Non repris : `dropdown_options` et `app_settings` (sans équivalent), `devices` (sans objet),
  `audit_logs` et `review_requests` (vides ; comptés au rapport).
- **Codes partagés** (décision du 2026-12-04, remplace celle du 2026-12-03) : un code-barres
  partagé par plusieurs livres est une erreur ou un choix d'éditeur que l'équipe confirme, et
  qu'eLib accepte ; chaque livre garde son code et le rapport le signale en **avertissement**. Le
  catalogue n'impose plus de code unique (index simple `(churchId, code)`) : il avertit à la
  saisie, et la caisse et le scanner demandent lequel quand un code en désigne plusieurs.
- **Contrôles** (rapport JSON et Markdown à chaque passage, résumé dans `importReport`) : nombre
  de lignes par table ; stock par livre et par origine ; chiffre d'affaires par jour ; dû par
  origine et par jour ; reversements cumulés et solde dû par origine (dont Cité Royale) ; écarts
  d'arrondi Float → centimes listés un par un. Bloquants : tout écart de total,
  demande de relecture en attente, vente dont les paiements ne couvrent pas les lignes.
- **Bascule** (`--switch --by <email>`) : dernier import, contrôles sans anomalie bloquante,
  puis `SWITCHED` et `logAudit`. Ensuite le script refuse tout passage pour cette église.

## UI

Bandeau « Mode reprise » en tête des écrans de la librairie (layout) : consultation seulement,
date du dernier passage et état des contrôles. Le vendeur historique s'affiche quand la vente n'a
pas de compte.

## Décisions & alternatives écartées

- Remplacement complet plutôt que la table de correspondance `bookshop_import_refs` de l'étude
  (§5.2) : même résultat (pas de doublon, ajout du nouveau) sans table ni règle de mise à jour
  ligne à ligne, puisque rien d'autre n'est saisi pendant la reprise.
- Script plutôt qu'un écran d'import : l'opération est rare, faite par l'opérateur avec le
  fichier de l'équipe eLib ; le bandeau suffit pour la recette.
- Lecture du dump SQL plutôt que du JSON : c'est le format remis ; un seul analyseur.

## Tests

Analyseur (échappements, `NULL`, nombres) ; correspondances ; contrôles sur un échantillon
synthétique (stock, dû, arrondis, doublons bloquants) ; remplacement (ordre d'effacement, refus
après bascule ou sur données existantes) ; mode reprise (écriture refusée, lecture permise).

### Amendement (2026-12-03) — aperçu de la vitrine

Décision de recette : un responsable de la librairie (`manage`) voit la vitrine `/librairie/<slug>`
même coupée ou en mode reprise, avec un bandeau « Aperçu » et sans réservation possible
(`canPreviewStorefront`, `src/app/librairie/[churchSlug]/_preview.ts` ; `storefrontChurch(slug,
true)`). Couvertures servies en `private, no-store` dans ce cas. Tout autre visiteur reçoit
toujours la même « page non disponible » ; la route de réservation publique n'est pas ouverte.

## Lot 8a — Ergonomie d'une librairie : vue client et vue gestionnaire

### Vérification de conformité (constitution)

- [x] Aucune migration, aucune permission nouvelle. Une seule donnée publique en plus : le
  résumé, l'éditeur et l'ISBN d'un livre **actif** dans `publicStorefront` (déjà publics dans
  eLib ; jamais de quantité, d'origine ni de prix d'achat)
- [x] Mode reprise toujours appliqué côté serveur (409, lot 2) ; l'écran ne fait que ne plus
  proposer le geste
- [x] **Design system** uniquement (ADR-0018) : `SearchInput`, `FilterChip`, `SegmentedControl`,
  `Switch`, `Select`, `DataTable`, `StatusChip`, `Badge`, `Modal`, `BottomSheet`, `Button`,
  `IconButton`, `EmptyState`, `Alert` ; tokens sémantiques, aucune couleur en dur ni classe de
  palette (règle ESLint) ; thème clair et sombre. La conception d'eLib est reprise pour la
  **structure** (modes de vue, filtres, fiche, panier), jamais pour ses couleurs ni son CSS
- [x] **Harnais** : `e2e/librairie.spec.ts` (Playwright + axe, projets ordinateur et mobile) ;
  vérification visuelle 360 px et ordinateur avec la reprise eLib

### Règles

- **Vitrine** (`StorefrontClient`, découpée en `StorefrontHeader`, `BookGrid`, `BookList`,
  `BookSheet`, `CartPanel`) : recherche `SearchInput`, catégories `FilterChip` (une active,
  « Toutes »), `Switch` « Disponibles seulement », `SegmentedControl` Mosaïque / Liste, mode
  dans `localStorage` (`koinonia-bookshop-view`). Fiche du livre en `Modal` (ordinateur) /
  `BottomSheet` (téléphone). Panier : bouton à compteur fixe dans l'en-tête, panneau en
  `BottomSheet` sur téléphone et en colonne collante à droite sur ordinateur ; formulaire de
  réservation inchangé (Turnstile, consentement daté). Aperçu (lot 2) : panier masqué.
- **Vignette sans couverture** (`BookCover`, partagé vitrine et catalogue, sous
  `src/components/bookshop/` ou dupliqué si la frontière l'exige) : ratio 2:3, fond
  `surface-sunken`, bordure `line`, titre en `ink-muted` sur 4 lignes, icône `BookOpen`.
- **Catalogue** : `SegmentedControl` Tableau / Couvertures (mode dans `localStorage`). La page
  charge `stockOverview` (packs par composants) → `stock[bookId] = { total, low }`. Filtres
  `Select` catégorie, état (actifs / packs / retirés / tous) et complétude ; la complétude est une
  **fonction pure** `bookCompleteness(book)` (`@/modules/bookshop/schemas`) → manques parmi
  `isbn`, `cover`, `author`, `description`, `price`. Tri : `DataTable` si le tri y existe, sinon
  tri local par en-tête cliquable accessible (`aria-sort`).
- **Écriture possible** : `requireBookshopPage` renvoie `writable` (= pas en reprise). Chaque
  page combine ses droits d'écriture à `writable` ; caisse et scanner affichent un `EmptyState`
  « Indisponible pendant la reprise » avec liens vers Ventes et Stock.
- **Bandeau** : fonction pure `importBannerText(report)` → « N point(s) à corriger dans eLib
  avant la bascule » ou « Données conformes, prêtes pour la bascule ».
- **Réservations** : « Livres » = lignes, sinon la note en italique.
- **Caisse** : en-tête sur deux lignes sous 640 px, « Changer de vendeur » en `IconButton`
  libellé.
- **Statistiques** : `SegmentedControl` de raccourcis qui fixent `du`/`au` ; « Depuis le
  début » = `firstSaleAt` exposé par `bookshopStats`.

### Tests

Unitaires : `bookCompleteness`, `importBannerText`, `requireBookshopPage` (`writable`),
`firstSaleAt`, champs publics de `publicStorefront` (aucune quantité). Bout en bout
(`e2e/librairie.spec.ts`) : l'Admin crée un livre et ouvre la vitrine ; accueil, catalogue
(deux modes) et vitrine (deux modes, fiche, panier) passent axe sur ordinateur et mobile ; le
STAR reçoit 404 sur `/ressources/librairie`.

## Lot 8b — Tableau de bord des statistiques (retour de recette du 2026-12-04)

Décisions du 2026-12-04 : moment de service choisi à la caisse comme dans eLib ; les quatre
tranches d'âge d'eLib ; genre « Couple » ; pas de question en langage naturel.

### Modèle de données

Migration `librairie_tableau_de_bord` : `bookshop_sales.moment` (`VARCHAR(60)`, nul) et valeur
`COUPLE` de `BookshopBuyerGender`. Les valeurs `AGE_*` de `BookshopBuyerAge` restent (ventes
existantes) mais ne sont plus proposées ; `buyerAgeGroup` (`@/modules/bookshop/schemas`) les range
dans la tranche d'eLib (18–25 → Jeune adulte, 26–65 → Adulte), pour les statistiques comme pour le
tableau de bord.

### Services

- `saleInputSchema.moment` (60 caractères) ; `createSale` l'enregistre, `serializeSale` le rend.
  Liste `SERVICE_MOMENTS`, `NO_MOMENT` (« En semaine / Autre ») pour une vente sans moment.
- Reprise d'eLib : `buyerGender` reconnaît couple et famille ; `buyerAge` reconnaît
  « Enfant / Ado » ; `apply` écrit `moment` (vente, à défaut session) et laisse la note intacte.
- `bookshopDashboard(churchId, période)` (`services/dashboard.ts`, exporté par l'index) : jeu de
  faits **sans donnée nominative** — ventes (jour, moment, genre, tranche, S.T.A.R., moyen
  principal = plus gros règlement ; un avoir reprend les attributs de la vente corrigée), lignes,
  allocations (livre vendu, livre sorti, origine, quantité, CA et part due en centimes), livres
  (catégorie, éditeur, prix, seuil, stock, couverture, dernière réception, ventes depuis et sur
  30 jours), stock courant et série de stock par jour reconstituée **à rebours** depuis le stock
  courant (réceptions, ajustements appliqués, ventes), CA mensuel depuis la première vente
  (saisonnalité). Chargé par la page serveur avec `bookshopStats` : **aucune nouvelle route**.

### Calculs (client, purs)

`statistiques/_dashboard.ts` (dossier de la page, la frontière interdisant un import interne du
module) : `buildRows` (packs comptés pour un ou éclatés), `keyOf`/`labelOf` (onze dimensions),
`applyFilters` (avec dimension exclue : un bloc garde ses autres tranches), `aggregate`,
`metricValue` (neuf mesures), `breakdown` (ordre naturel ou CA), `kpis`, `evolution` (granularité
Auto d'eLib : ≤ 14 j jour, ≤ 90 j semaine, sinon mois ; plafond de 45/52/24 périodes ; moyenne
mobile sur trois), `forecastNext` (**mêmes étapes qu'eLib** : moyenne pondérée des quatre
dernières périodes + pente × 0,25, corrélation stock de début → CA si r > 0,15, vélocité par livre
× stock, saisonnalité du mois sur l'historique, plafond du stock, fourchette ± 0,75 écart type des
huit dernières périodes), `restockPulse`, `lowStock`, `matrix`, `matrixCsv` (BOM, « ; »).

### UI

`StatsClient` : période et exports inchangés, puis `Tabs` (mode état) « Vue d'ensemble »,
« Data Studio », « Tableaux » (tableaux existants ; « Rapport A4 » bascule sur cet onglet puis
imprime). `Overview` : Recharts, couleurs `--series-1…8` (nouveaux tokens de `globals.css`, palette
catégorielle validée en clair et en sombre — daltonisme, contraste —, couleur d'une origine = son
rang fixe), texte en encres du thème ; blocs de répartition en listes de boutons `aria-pressed`
(barre, part des tickets, ex., montant). `Studio` : `Select`, `FilterChip`, tableau HTML (en-têtes
de ligne collants, défilement horizontal sur téléphone), intensité d'une seule teinte plafonnée
pour la lisibilité. Caisse : `Select` « Moment de service » mémorisé par `useStoredView`.

### Écarts avec eLib (assumés)

Pas de second axe (stock dans son propre graphique) ; éditeurs en barres classées au lieu d'une
mosaïque ; pas de fenêtre « statistiques du livre » (filtre « Livre ») ; pas de question en
langage naturel ; filtre « Paiement » sur le moyen principal (eLib pondère par la part payée) ;
pouls sans mini-courbe de stock.

### Tests

Unitaires (`statistiques/__tests__/dashboard.test.ts`, données fictives) : indicateurs avec
avoir, packs éclatés ou non, filtres croisés et ordre naturel, matrice et CSV, évolution par
origine, tendance et prévision, pouls et autonomie. Reprise : couple, famille, « Enfant / Ado ».
Bout en bout : l'écran des statistiques est déjà contrôlé par axe (ordinateur et mobile) ; ajout
des onglets Vue d'ensemble et Data Studio.

## Lot 8c — Retours de recette du responsable (2026-12-04)

Décisions du 2026-12-04 : lots de réception avec lien Metanoia ; ventes hors session lues par
journée (aucune session fictive) ; « Catégorie » devient « Thème » ; « Plus que N » en vitrine
sous le seuil de stock faible. Le renommage de l'origine « Editheos » en « Editheos Lyon » est
une donnée : il se fait dans Paramètres après la bascule (un réimport l'écraserait avant).

### Vérification de conformité (constitution)

- [x] Migration Prisma (jamais `db push`) ; `churchId` sur la nouvelle table, église de l'objet
      pour la route `[id]` (`forObject`)
- [x] Aucune permission nouvelle : capacités existantes (`view`, `sell`/`manage`, `treasury`)
- [x] Routes déclarées par le préfixe `/api/bookshop` du manifeste ; `contract.ts` voisin,
      `npm run openapi`
- [x] Composants du design system ; vérification sur téléphone

### Modèle de données

Migration `librairie_lots_reception` : table `bookshop_receipt_batches` (église, origine, date,
`label` 120, `externalRef` 100, `externalUrl` 500, `note` 500, auteur, dates) et
`bookshop_receipts.batchId` (nul : réceptions à l'unité et au scanner). Toutes les réceptions
d'un lot ont l'origine du lot ; la part due reste figée par réception.

### Services et API

- `createReceiptBatch` (transaction : lot + réceptions, livres stockables, origine active, livres
  distincts, 200 au plus), `updateReceiptBatch` (nom, note, Metanoia seulement),
  `listReceiptBatches`, `receiptBatchChurchId` ; `listReceipts` rend le lot de chaque réception.
- `GET`/`POST /api/bookshop/receipt-batches` (`view` / `sell`·`manage`), `PATCH
  /api/bookshop/receipt-batches/[id]` (`sell`·`manage`, église du lot). Lien Metanoia : https.
- Ventes : `outsideSessionDays` (jour de Paris, ventes, recette, règlements, lien Metanoia) ;
  `listSales({ day })` (ventes hors session de ce jour) ; `dailySyncOf(date)` pour une session.
  Le lien s'écrit par la route existante `PUT /api/bookshop/daily-sync/[date]` (`treasury`).
- Vitrine : `fewLeft` = stock si `0 < stock ≤ minStock`, sinon nul.
- Reprise : lots d'eLib regroupés par (date, origine, note) ; nom = note, à défaut « origine —
  date » ; « Standard » et « Pack » (casse ignorée) → thème vide.

### UI

- Stock › Réceptions : tableau des lots (nom, date, origine, livres, exemplaires, Metanoia),
  détail en fenêtre (lignes, modification du nom, de la note et du lien), « Nouveau lot »
  (lignes livre + quantité + coût, ajout et retrait), puis « Réceptions sans lot ».
- Ventes : le sélecteur propose les sessions puis chaque journée hors session ; une journée
  montre recette, règlements et lien Metanoia (« Lien Metanoia » si `treasury`) ; une session
  montre le lien de son jour. Fenêtre Metanoia partagée avec la trésorerie
  (`_components/MetanoiaModal.tsx`).
- Libellés « Thème » (catalogue, filtres, vitrine, statistiques, Data Studio, guide, fiches de
  l'assistant) ; « Sans thème » pour un livre sans thème.
- Vitrine : pastille « Plus que N » (ton avertissement).

### Tests

Services des lots (transaction, origine, pack refusé, doublon), regroupement de la reprise et
thèmes vidés, `fewLeft`, journées hors session ; e2e : lots et journée.

## Lot 8d — La librairie à portée de main (2026-12-05)

Aucune donnée nouvelle, aucune permission, aucune route : l'Accueil et la recherche lisent ce
que la librairie expose déjà.

### Vérification de conformité (constitution)

- [x] Aucune migration, aucune route API, aucune permission
- [x] `src/app` n'importe la librairie que par son index et ses gardes (`@/modules/bookshop`,
      `@/modules/bookshop/auth`)
- [x] Composants du design system (`StatusChip`, liens de ligne de l'Accueil) ; téléphone vérifié

### Conception

- **Résumé** `bookshopHomeSummary(churchId, access)` (`services/home.ts`, exporté par l'index) :
  une requête par compte, chacune seulement si la capacité de l'écran cible est là — caisse
  ouverte (`sell`, `bookshopCashSession` `OPEN`), réservations `PENDING` (`sell`), commandes du
  fournisseur `SENT`/`RECEIVED`/`PREPARING` (`manage`), ajustements `PENDING` (`manage`),
  sessions `CLOSED` à valider (`manage`). Mêmes règles que `BOOKSHOP_SCREENS`.
- **Carte** `BookshopHomeCard` (`src/app/(auth)/accueil/`), rendue en `Suspense` dans la colonne
  principale après « À traiter » ; un échec de lecture la retire seulement. Mode reprise :
  `bookshopImportState` ⇒ pas de « Ouvrir la caisse ».
- **Raccourci** : clé `bookshop` dans `SCREENS` de `home-shortcuts.ts`, équipe `bookshop` dans
  `HomeTeams`/`TEAM_SHORTCUTS` ; `loadHomeTeams` la lit sur `access.team` (une requête, seulement
  si la navigation montre la librairie).
- **Recherche** : `NavSpace.searchPages` (pages trouvées par la recherche, absentes du menu),
  remplies pour Ressources depuis `bookshopScreens` de l'entrée de navigation
  (`visibleBookshopScreens`, `@/modules/bookshop/auth`, sur `BOOKSHOP_SCREENS` filtrés par
  capacité) ; `searchablePages` les ajoute avec le contexte « Ressources · Librairie ».

### Alternatives écartées

- Espace « Librairie » dans le menu ou destination de la barre du bas : nombre d'espaces fixe,
  barre du bas définie par rôle alors que l'équipe n'est pas un rôle.
- Files de la librairie dans « À traiter » : la carte les regroupe avec l'état de la caisse, ce
  que le responsable demandait ; pas de doublon.

### Tests

- `home-summary` (comptes selon capacités, rien sans capacité), raccourci d'équipe
  (`home-shortcuts`), `searchablePages` avec `searchPages`.

## Lot 8e — Série et tome, recherche par titre au scanner (2026-12-05)

### Vérification de conformité (constitution)

- [x] Migration Prisma (colonnes + reprise des données d'eLib), jamais `db push`
- [x] Aucune permission ni route nouvelle : les contrats `books` gagnent deux champs
      (`npm run openapi`)
- [x] Affichage par un composant partagé sur les tokens (`BookTitle`, `StatusChip`) ; téléphone
      vérifié (e2e mobile)

### Données

- `BookshopBook.series` (`VarChar(120)`) et `volume` (`VarChar(20)`), facultatifs, sans index (le
  catalogue d'une église est lu entier).
- Migration `097_bookshop_series_volume` : ajout des colonnes, puis **pour les seules églises
  passées par la reprise** (`bookshop_settings.importStatus` renseigné) — format exact posé par
  `bookTitle`/`bookSubtitle` : titre « X — S » ⇒ titre X, tome S (« Tome N » ⇒ « N ») ;
  sous-titre « Série : Y » ⇒ série Y, sous-titre vidé ; « Z · Série : Y » ⇒ série Y, sous-titre Z.
  Vérifié en production : un seul « — » par titre (41 livres), 45 séries.
- Reprise (`elib/map.ts`, `apply.ts`) : série et tome écrits dans leurs champs ; titre et
  sous-titre d'eLib intacts.

### Partagé (`@/modules/bookshop/schemas`, pur)

- `bookVolumeLabel(volume)` : « Tome N » pour un nombre, sinon tel quel ;
  `bookFullTitle(b)` : « titre — Tome N » pour les textes ; `bookMatches(b, q)` : titre, série,
  tome (libellé compris), auteur, éditeur, code — une seule règle pour toutes les recherches.
- Schéma `bookInput` : `series`, `volume` (`optionalText`).

### UI

- `BookTitle` (`src/components/bookshop/`) : titre tronqué + puce `StatusChip` du tome qui ne
  rétrécit jamais, série en dessous (`text-ink-muted`). Utilisé dans la caisse (résultats,
  panier), le scanner, le catalogue (tableau, couvertures), le stock, les réservations, les
  commandes (catalogue partagé, sachets) et la vitrine (carte, fiche).
- Textes (ventes, statistiques, export, emails de réservation, lignes de commande) :
  `bookFullTitle`.
- Fiche du livre (`BookModal`) : champs « Série » et « Tome ».
- Scanner : le champ devient « Code, titre ou série » ; un code connu agit comme un scan, sinon
  la liste des livres trouvés (couverture, `BookTitle`, auteur) permet d'en choisir un.

### Alternatives écartées

- Laisser le tome dans le titre et éviter la troncature : le titre long resterait coupé ailleurs
  (puces, colonnes) et la recherche par série serait impossible.
- Un objet « Série » avec ses tomes : aucun besoin de regrouper ni de compter, deux champs
  suffisent.

### Tests

- `schemas` : `bookVolumeLabel`, `bookFullTitle`, `bookMatches` ; reprise (`map`) : série et tome
  séparés ; e2e : recherche par titre au scanner et tome visible sur téléphone.

