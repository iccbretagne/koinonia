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
