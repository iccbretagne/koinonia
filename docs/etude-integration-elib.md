# Étude préalable — Intégration d'eLib (librairie) dans Koinonia

- **Date** : 2026-11-30 (révisée le même jour après les arbitrages, puis le 2026-12-02)
- **Objet** : préparer l'intégration du projet `iccbretagne/eLib` (dossier `../eLib`, commit `9efdd6b`) dans Koinonia
- **Statut** : étude validée dans ses grandes lignes. Elle sert d'entrée à `/specify`
- **Demande** : le portage est demandé par l'équipe eLib elle-même. Elle participe à la recette

---

## 1. Synthèse et décisions prises

eLib est une application de librairie complète : caisse au culte, stock à partie double, deux
origines de stock (Cité Royale en dépôt-vente, ICC Rennes en fonds propre), reversements,
trésorerie de caisse, réservations, vitrine publique, scanner mobile, commandes des autres
églises et tableaux de bord. Elle compte environ **74 000 lignes de TypeScript**, dont environ
60 000 pour l'interface, **75 routes API** et **24 modèles Prisma**.

La stack est celle de Koinonia. Les fondations, elles, ne sont pas compatibles :

| Point | eLib | Koinonia | Conséquence |
|---|---|---|---|
| Persistance | Toute la base est chargée en mémoire (`readDb`/`mutateDb`), et les écritures vont dans `data/elib-store.json`, pas dans MariaDB | Prisma 7 transactionnel | Toute la couche de données est à réécrire |
| ORM | Prisma 6, `@prisma/client` | Prisma 7 ESM, driver adapter | Schéma à reprendre |
| Multi-tenant | Une seule église | `churchId` partout (ADR-0002) | `churchId` sur chaque table |
| Identité | Google `ADMIN`/`VIEWER`, prénoms de caisse sans compte, jetons d'appareil mobile | Comptes et rôles par église | Comptes Koinonia uniquement |
| Droits | Aucune route n'est protégée. Le rôle est lu dans l'en-tête `x-elib-role`, et l'accès vaut ADMIN par défaut | Permissions de manifeste, `contract.ts` | À construire |
| Montants et dates | `Float` et dates en `String` | Centimes `Int` et `DateTime` | Conversion lors de la reprise |
| UI | Couleurs ICC brutes, CSS hérité, composants de 3 000 lignes | Design system à tokens | Interface à reconstruire |
| Temps réel | SSE avec hub en mémoire | HTTP sans état | À reconsidérer (§4.5) |

### Décisions actées

| # | Décision |
|---|---|
| 1 | **Module natif `bookshop`** (« Librairie »), désactivable par `ENABLED_MODULES`. Pas d'application eLib séparée |
| 2 | **Une vente = un compte Koinonia.** Le prénom de caisse (`StaffUser`) et l'appareil appairé (`PairedDevice`) disparaissent |
| 3 | **Partage du catalogue entre églises sur le modèle de l'audio** (spec 036, ADR-0010). Les commandes inter-églises passent par ce partage (§3) |
| 4 | Navigation : proposition au §6 |
| 5 | **Pas d'annulation par instantané (*undo*)** : une correction se fait par un mouvement inverse (ajustement, avoir) |
| 6 | **On reprend tout l'historique**, avec un import **rejouable** jusqu'à la bascule (§5) |
| 7 | **Genre, tranche d'âge et « STAR » sont conservés sur les ventes** : ce sont des statistiques de suivi des ventes par typologie de population, sans donnée nominative |
| 8 | Portage demandé par l'équipe eLib : pas de gel à négocier, mais l'équipe doit cesser les évolutions de fond côté eLib et participer à la recette |
| 9 | Commandes inter-églises : le fournisseur reçoit, par sachet, **le prénom et l'initiale du nom** (« Marie D. ») avec les quantités par titre. Nom complet et téléphone restent dans l'église invitée (2026-12-02) |
| 10 | **`PublisherWebsite` (recherche Shopify des éditeurs) et le lien Metanoia sont repris tels quels**, dans les premiers lots (2026-12-02) |

---

## 2. Ce qu'eLib fait (inventaire fonctionnel)

| Domaine | Écrans eLib | Tables | Logique réutilisable |
|---|---|---|---|
| Catalogue | `/catalogue`, `/catalogue-admin` | `Book`, `PackItem`, `PublisherWebsite`, `DropdownOption` | Utilitaires de séries, `book-integrity.ts` |
| Stock à partie double | `/stocks`, `/commandes` | `Lot`, `Adjustment` | **`pos-allocation.ts`** (stock dérivé, FIFO, `prorateCents`) |
| Caisse | `/caisse`, raccourcis F1–F12 | `ServiceSession`, `Sale`, `SaleLine`, `SalePayment`, `Allocation` | Allocation et ventilation multi-paiements |
| Reversements | `/tresorerie` | `Settlement`, `Owner` | Règles `reversePct` |
| Trésorerie de caisse | `/tresorerie` | `CashMovement`, `DailySalesSync` (lien Metanoia) | Logique |
| Réservations | comptoir, vitrine | `Reservation` | `reservations-gdpr.ts` |
| Vitrine publique | `/vitrine` | catalogue | — |
| Scanner mobile | `/mobile` | `PairedDevice` | Parsers code-barres/ISBN, OCR TS (`services/ocr/*`) |
| Commandes inter-églises | `/referent` | **aucune** : `localStorage`. Depuis `9efdd6b`, la transmission crée des `Reservation` | Modèle de statuts |
| Relecture | demandes de modification | `ReviewRequest` | `review-requests.ts` |
| Journal | `/audit` | `AuditLog` | — |
| Rapports | `/dashboard`, A4, Excel | — | `overview-compute`, `dashboard-utils` |
| Parcours guidés | `/parcours` | — | Contenu (à reprendre dans le guide et l'assistant) |

Tests à porter en premier, car ils fixent le métier : `pos-allocation`, `parity-non-regression`,
`integrity-and-reviews`, `reservations-gdpr`, `ocr-and-barcode`.

---

## 3. Partage du catalogue entre églises (modèle audio)

### 3.1 Principe

C'est le même mécanisme que `AudioLibraryShare` (spec 036). Une église **fournisseur** (celle
qui a la librairie, Rennes aujourd'hui) **ouvre son catalogue** à une église **invitée**
(Vannes, …) par un octroi dirigé :

```
BookshopCatalogShare { ownerChurchId, guestChurchId, createdById, createdAt, revokedAt? }
```

- L'église fournisseur gère ses partages (`bookshop:manage`), écran « Partages » de la
  librairie, et peut ajouter ou révoquer un partage. Chaque geste est journalisé et prévient
  l'église invitée.
- Il n'y a ni hiérarchie d'églises ni héritage : seulement des octrois nommés, comme pour
  l'audio (ADR-0010, alternatives écartées).
- Le partage est **unidirectionnel**. Si deux églises ont chacune une librairie, il faut deux
  octrois.

### 3.2 Ce que le partage ouvre, et rien d'autre (« une capacité, pas un statut »)

| L'église invitée peut | L'église invitée ne voit jamais |
|---|---|
| Consulter le catalogue actif du fournisseur : titre, auteur, couverture, prix, packs | Le stock exact, les lots, les origines, les reversements |
| Voir une **disponibilité indicative** (« disponible », « stock faible », « sur commande ») | Les ventes, les sessions de caisse, la trésorerie du fournisseur |
| **Passer des commandes** au fournisseur et suivre leur avancement | Les réservations et les commandes des autres églises |

Les gardes sont dans le module (`@/modules/bookshop/auth`), comme `requireAudioListenAccess` :
- `requireBookshopCatalogAccess(ownerChurchId)` : Super Admin, ou rôle dans l'église
  fournisseur, ou partage actif vers une église où l'appelant a le droit de commander. Sinon `404`.
- `requireBookshopOrderAccess(orderId)` : l'église qui fait foi est celle de la commande, vue
  par le côté appelant (client ou fournisseur).
- **Test de non-contamination** obligatoire (ADR-0010) : passer ces gardes ne donne aucune autre
  permission dans l'église fournisseur. Le corpus d'isolation existant ne change pas.

### 3.3 Commandes inter-églises (remplace `/referent`)

**Qui commande dans l'église invitée** : la permission `bookshop:order` (Admin, Secrétaire) et
les membres d'un département de fonction `LIBRAIRIE` **de l'église invitée**. Ces membres sont
les référents. Ils n'ont pas besoin que l'église invitée ait sa propre librairie.

**Cycle** (reprise des statuts de `/referent`) :

```
Côté invité :      Brouillon → Envoyée
Côté fournisseur : Reçue → En préparation → Prête (ou partiellement : lignes « Indisponible »)
                   → Remise à l'église → Réglée
Annulation possible tant que la commande n'est pas « Prête ».
```

- **Partie double préservée** : la remise d'une commande au référent est enregistrée chez le
  fournisseur comme une **vente** au canal « Commande d'église », avec l'église cliente comme
  client. L'allocation FIFO et les sommes dues à Cité Royale s'appliquent comme pour toute
  vente. Aucun stock ne bouge hors de ce mouvement.
- **Règlement** : l'église invitée règle le fournisseur (virement, espèces remises). Ce
  règlement est saisi par le fournisseur et lu par sa trésorerie (§4.5).
- **Données personnelles** : le détail par fidèle (nom complet, téléphone) **reste dans l'église
  invitée**, sur sa commande. Le fournisseur ne reçoit que les quantités par titre et, par
  sachet, **le prénom et l'initiale du nom** (« Marie D. », décision 9). Ces libellés suivent la
  purge RGPD de la commande (§4.6).
- **Notifications** (domaine `bookshop`) : commande reçue (fournisseur), commande prête,
  indisponibilités et commande remise (référents invités).

**ADR à rédiger (ADR-0036)** : l'ADR-0010 couvre une **lecture** transverse. Ici, l'église
invitée **crée** un objet que l'église fournisseur traite. C'est une écriture partagée entre
deux tenants, avec une répartition des données personnelles par côté. Ce motif est nouveau, donc
il demande son propre ADR, qui s'appuie sur l'ADR-0010.

### 3.4 Hors périmètre (à garder en tête)

- Une église invitée qui tiendrait sa propre caisse sur le stock du fournisseur (dépôt
  déporté). Le modèle `Owner`/`reversePct` le permettrait plus tard : la librairie de Vannes
  aurait une origine « ICC Rennes » à `reversePct = 100`.
- Lier une origine (`Owner`) à une église Koinonia, par exemple si Cité Royale devenait tenant.
  Pour l'instant, une origine reste un fournisseur libellé.

---

## 4. Conception

### 4.1 Permissions et équipe

| Permission | SA | Ad | Sec | Compt | Usage |
|---|---|---|---|---|---|
| `bookshop:view` | x | x | x | x | Consulter le stock, les ventes et les statistiques |
| `bookshop:sell` | x | x | | | Tenir la caisse |
| `bookshop:manage` | x | x | | | Catalogue, réceptions, ajustements, origines, validation des journées, relecture, partages, commandes reçues |
| `bookshop:treasury` | x | x | | x | Reversements, mouvements de caisse, règlements des églises |
| `bookshop:order` | x | x | x | | Commander auprès d'une église fournisseur |

Les autres rôles ne sont pas élargis. L'accès réel de l'équipe passe par la **fonction de
département `LIBRAIRIE`** (ADR-0014, sur le modèle de `NAVETTE`) :
- les membres (STAR compris) vendent, réceptionnent, déclarent un ajustement **soumis à
  relecture**, prennent une réservation et, dans une église invitée, commandent ;
- les responsables et adjoints ont les droits de `bookshop:manage` dans leur église.

Composer ce département devient une décision de sécurité. Le Ministre du ministère n'y gagne
rien d'office.

### 4.2 Vendeur et session de caisse

- Chaque vente porte le **compte connecté** (`sellerId`). Plusieurs bénévoles peuvent vendre
  pendant la même session de caisse.
- La **session de caisse** (ouverture avec fond de caisse, clôture avec comptage et écart
  justifié) est ouverte et fermée par un compte de l'équipe. Elle peut se rattacher à
  l'**événement** du culte (`Event`), ce qui remplace le « moment » libre (`1er Culte`…).
- Sur un PC de caisse partagé, chaque bénévole se connecte à sa relève. Il faudra un geste
  rapide « Changer de vendeur » (déconnexion et reconnexion) : à concevoir en spec.

### 4.3 Données

- Montants en **centimes `Int`**, dates en `DateTime` ou `@db.Date`, statuts en enums Prisma.
- Le **stock reste dérivé et n'est jamais stocké** : lots + ajustements − allocations. Pas de
  cache sans mesure ni ADR.
- **Ventes** : transaction unique (vente, lignes, paiements, allocations FIFO), verrou sur les
  lots consommés, clé d'idempotence.
- `Lot.qtyIn` et `Lot.ownerId` ne se modifient pas après coup : une correction passe par un
  ajustement.
- **Statistiques de typologie** (genre, tranche d'âge, STAR) : conservées sur la vente, sans
  rattachement à une personne, et exploitées seulement en agrégats. Cette finalité est à
  inscrire au registre (décision 7).
- **Couvertures** : module `storage` (S3), réencodées en WebP (`sharp`). La recherche passe par
  Google Books et OpenLibrary au travers de `safe-fetch` (garde SSRF).
- `DropdownOption` devient un petit référentiel par église (catégories, types). Les moyens de
  paiement passent en enum.

### 4.4 Caisse, mobile et hors ligne

- **Scanner mobile** : page connectée de la librairie (application installée, spec 070),
  lecteur code-barres caméra. Le panier scanné est **persisté en base** (« panier en attente »)
  et la caisse le récupère par interrogation toutes les 2–3 s. Cela évite le hub SSE en mémoire
  et l'état perdu au redémarrage. Si le SSE paraît indispensable en recette, il faudra un ADR.
- **OCR de factures** : eLib lance un processus Python. Si on le garde, il passe par le
  **worker** hors Next.js (ADR-0007, table de jobs). Sinon, on le reporte (lot 7+).
- **Hors ligne** : la caisse au culte correspond au cas de l'ADR-0026 (instantané, file
  IndexedDB, synchronisation idempotente). Les identifiants de vente générés côté client
  servent de clé d'idempotence dès le lot 2, pour que l'ajout du hors ligne ne casse rien.

### 4.5 Liens avec les autres modules

- **Trésorerie** : reprise par lecture (ADR-0027). Le registre de trésorerie lit les
  encaissements espèces et Wero de la librairie, les reversements à Cité Royale et les
  règlements des églises clientes. `bookshop` n'importe jamais `treasury`. Le « Remis depuis »
  ou « Payé depuis » est posé par la couche `src/app` et vérifié par `assertTreasuryDateOpen`,
  comme pour la navette.
- **Planning** : rattachement de la session de caisse à l'événement.
- **Notifications** : domaine `bookshop` (réservation disponible, commandes, stock bas, journée à
  valider, relecture en attente).
- **Vitrine publique** : page sans session, catalogue actif et réservation (Turnstile, débit
  limité, consentement daté), sur le modèle de `/rejoindre`.
- **Assistant et MCP** (lot 7+) : lectures « stock d'un titre », « ventes du jour », « commandes
  à préparer », ajoutées à la liste blanche `MCP_TOOLS`.

### 4.6 RGPD

- Réservations et commandes : purge et anonymisation à 365 jours après clôture, **journal
  compris**, par une **tâche cron** `bookshop` (ADR-0021).
- Aucun nom de client dans un texte de notification ni dans `logAudit`.
- Le détail nominatif des commandes inter-églises reste dans l'église invitée (§3.3).

---

## 5. Reprise des données (rejouable)

### 5.1 Principe

Un seul **format pivot** : l'export JSON d'eLib (`GET /api/export?format=json`, ou directement
`data/elib-store.json`). C'est la forme `ElibDatabase`, qu'eLib utilise aussi bien en mode JSON
qu'en mode Prisma.

- Si les données vivent encore dans la **v1** (SQLite `librairie.db`), on les passe d'abord par
  le script existant d'eLib (`scripts/migrate-sqlite-to-prisma.ts`), qui produit ce même JSON.
  L'import Koinonia n'a ainsi qu'un seul format à connaître.
- Le script Koinonia (`prisma/scripts/import-elib.ts`, sur le modèle de l'import Mediaflow) prend
  en entrée le fichier, l'église cible et l'option `--dry-run`.

### 5.2 Rejouable jusqu'à la bascule

- Chaque ligne importée garde sa **référence source** (table de correspondance
  `bookshop_import_refs(churchId, entity, sourceId, targetId)`). Un second passage **met à
  jour** au lieu de dupliquer, et ajoute ce qui est nouveau.
- Tant que la bascule n'est pas prononcée, la librairie de l'église est en **mode reprise** :
  elle est visible par l'équipe pour la recette, mais toute écriture est refusée. On peut donc
  réimporter autant de fois que nécessaire pendant que les libraires continuent à travailler
  sur eLib.
- **Bascule** : dernier import, contrôles (§5.4), passage en mode actif par un geste journalisé.
  L'import est ensuite **verrouillé** pour cette église, et eLib passe en lecture seule.

### 5.3 Correspondances (« on garde tout »)

| Source eLib | Cible Koinonia | Remarque |
|---|---|---|
| `owners` | origines de l'église | `reversePct`, priorité, couleur (couleur d'identité, exception ESLint documentée) |
| `books`, `packItems` | catalogue, packs | Couvertures envoyées vers S3. Codes non uniques conservés |
| `lots`, `adjustments` | lots, ajustements | Coûts convertis en centimes |
| `serviceSessions` | sessions de caisse | Ouvert/fermé par : compte si correspondance, sinon nom historique |
| `sales`, `saleLines`, `salePayments`, `allocations` | ventes, lignes, paiements, allocations | **Allocations importées telles quelles, pas recalculées**, pour que l'historique et les sommes dues restent exacts. Typologie conservée |
| `settlements`, `cashMovements`, `dailySalesSync` | reversements, mouvements, lien Metanoia | — |
| `reservations` | réservations | Les réservations déjà purgées restent anonymes |
| `reviewRequests` | demandes de relecture | Celles en attente sont à traiter avant la bascule ou importées en attente |
| `auditLogs` | **journal historique en lecture seule** (`bookshop_legacy_audit`) | Pas de `logAudit` (forme différente), pas d'*undo*. Soumis à la même purge RGPD |
| `dropdownOptions`, `appSettings`, `publisherWebsites` | référentiels et réglages de l'église | — |
| `staffUsers` | **correspondance uniquement** | Prénom → compte Koinonia de l'église (table validée à la main). Sinon, le texte est gardé comme « vendeur historique » |
| `pairedDevices` | **non importés** | Jetons sans objet : les téléphones utilisent la session Koinonia |
| Commandes `/referent` (`localStorage`) | **non récupérables côté serveur** | Elles doivent être soldées ou transmises (elles deviennent alors des réservations) avant la bascule, puis ressaisies si besoin |

Les champs nommés (`userName`, `openedBy`…) restent du texte historique quand aucun compte ne
correspond. On ne crée jamais de compte fictif.

### 5.4 Contrôles automatiques (bloquants en bascule)

Ces contrôles comparent la source et la cible :
- stock dérivé **par livre et par origine** ;
- chiffre d'affaires et total dû à chaque origine, **par jour** ;
- reversements cumulés et solde restant dû à Cité Royale ;
- nombre de lignes par table ;
- écarts d'arrondi Float → centimes listés un par un (un écart sur un total bloque).

Le rapport est produit à chaque passage, y compris en `--dry-run`. Les anomalies déjà connues
d'eLib (scripts de rapprochement dans `../eLib/scripts`) sont à **corriger dans eLib par des
mouvements** avant la bascule, et non masquées par l'import.

---

## 6. Proposition de navigation

**Recommandation : un bloc « Librairie » dans l'espace Ressources**, plutôt qu'un douzième
espace.

- L'ADR-0033 fixe **onze espaces fermés**. Ressources rassemble les moyens de l'église (salles,
  offres, familles) et la librairie en est un. Un espace dédié obligerait à amender l'ADR-0033
  pour une activité qui ne concerne qu'une petite équipe.
- Pour tous les autres, rien ne change : l'entrée n'apparaît qu'aux personnes qui ont un accès
  (équipe `LIBRAIRIE`, `bookshop:*`, référents d'une église invitée).
- On suit le modèle de l'espace Médias : un **accueil à cartes** (`SpaceHome`), avec redirection
  directe s'il n'y a qu'une seule carte (cas typique d'un référent invité, qui arrive droit sur
  les commandes).

| Adresse (`paths.*`) | Écran | Accès |
|---|---|---|
| `/ressources/librairie` | Accueil à cartes | Tout accès librairie |
| `/ressources/librairie/caisse` | Caisse : **plein écran**, coquille masquée, raccourcis clavier | `bookshop:sell` / équipe |
| `/ressources/librairie/scanner` | Scanner mobile | `bookshop:sell` / équipe |
| `/ressources/librairie/catalogue` | Catalogue et packs | `bookshop:view` / équipe |
| `/ressources/librairie/stock` | Stock, réceptions, ajustements, inventaire | `bookshop:view` / équipe |
| `/ressources/librairie/ventes` | Ventes et sessions, validation des journées | `bookshop:view` / équipe |
| `/ressources/librairie/reservations` | Réservations | équipe |
| `/ressources/librairie/commandes` | Commandes **reçues** (fournisseur) ou **passées** (invité, catalogue partagé) | `bookshop:manage` / `bookshop:order` |
| `/ressources/librairie/tresorerie` | Reversements, mouvements, règlements des églises | `bookshop:treasury` |
| `/ressources/librairie/statistiques` | Tableau de bord, typologie, exports | `bookshop:view` |
| `/ressources/librairie/parametres` | Origines, référentiels, partages du catalogue, relecture | `bookshop:manage` |
| `/librairie/<église>` | **Vitrine publique** (adresse publique hors convention, comme `/donner/<slug>`) | Public |

Compléments :
- **Accueil** : une carte « Librairie » pour l'équipe les jours de culte (session ouverte, ventes
  du jour, réservations à servir), et le raccourci « Caisse » parmi les raccourcis de l'équipe
  (spec 093).
- **Mobile** : la barre du bas garde ses destinations, et la librairie se trouve dans « Plus ».
  Le scanner s'ouvre depuis la carte d'Accueil.
- **Finances** : pas de doublon d'écran. La trésorerie de l'église lit les flux de la librairie
  (§4.5), et l'écran de reversements reste dans la librairie.

---

## 7. Découpage (feature longue, branche `feat/librairie`)

| Lot | Contenu | Dépend de |
|---|---|---|
| 0 | Spec, ADR-0036 (partage et commandes entre églises), manifeste, permissions et matrice, fonction `LIBRAIRIE`, entrées de navigation | — |
| 1 | Catalogue, origines, stock à partie double (réceptions, ajustements, inventaire), couvertures S3, tests portés d'eLib | 0 |
| 2 | **Import rejouable** et mode reprise : catalogue et stock d'abord, puis tout l'historique au fil des lots (le script grandit avec le schéma) | 1 |
| 3 | Caisse : sessions, ventes multi-paiements, FIFO, sommes dues, typologie, validation de journée, plein écran | 1 |
| 4 | Reversements, reprise par lecture dans la trésorerie, statistiques et exports (`exceljs`) | 3 |
| 5 | Réservations, purge par cron, notifications, vitrine publique | 1 |
| 6 | Scanner mobile et panier en attente | 3 |
| 7 | **Partage du catalogue et commandes inter-églises** (§3) | 3, 5 |
| 8 | Recette avec l'équipe eLib sur données réimportées, puis **bascule** | 2–6 |
| 9+ | Hors ligne (ADR-0026), relecture des ajustements, OCR de factures (worker), outils MCP | — |

La **bascule est possible après le lot 8** sans attendre le lot 7. Aujourd'hui, les commandes
inter-églises n'existent qu'en navigateur ou sous forme de réservations, donc leur arrivée
après coup ne casse rien.

---

## 8. Points encore ouverts (à trancher dans la spec)

1. ~~Détail transmis au fournisseur pour les sachets~~ : tranché, décision 9.
2. Le geste « Changer de vendeur » sur le PC de caisse partagé.
3. La disponibilité indicative montrée aux églises invitées : seuils de « stock faible ».
4. ~~Sort de `PublisherWebsite` et du lien Metanoia~~ : tranché, décision 10.
5. La source effective des données : v1 SQLite ou JSON v2. Le pipeline (§5.1) couvre les deux,
   mais il faut connaître le point de départ pour planifier la recette. **À demander à l'équipe
   eLib avant le lot 2** ; cela ne bloque pas la spec.
