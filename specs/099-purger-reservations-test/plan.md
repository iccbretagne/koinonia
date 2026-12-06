# Plan technique — Billetterie : purger les réservations de test

- **Spec associée** : `./spec.md`
- **Statut** : Validé
- **Mis à jour le** : 2026-12-06

> Ce plan traduit la spec en **approche technique** conforme à `../constitution.md`.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : route et MCP importent `@/modules/ticketing` (index) et `@/modules/ticketing/auth`
- [x] **Sécurité** : `requireEventAction(id, "configure")` (session, église de l'événement, 404 hors église) ; mêmes droits revérifiés à la confirmation MCP
- [x] **Permissions** : aucune permission nouvelle ; `configure` = Organisateur, et `ticketing:manage` est organisateur implicite (matrice `EVENT_ACTIONS` inchangée)
- [x] **Validation** Zod : corps de `POST` (`fingerprint`, `confirmText`) dans `contract.ts`
- [x] **Migration** : une colonne `testPurgedAt` sur `ticketing_events`
- [x] **Enums** : `@/generated/prisma/client`
- [x] **UI** : `ConfirmModal`/`Modal`, `Input`, `Alert`, `Button` de `src/components/ui/`

## Approche générale

Un service du module `ticketing` produit un **aperçu** (comptes, montants, liste des réservations,
empreinte de l'état), puis **purge** dans une transaction si l'empreinte n'a pas changé. Les
compteurs de places, de stocks et de présences sont **calculés à la lecture** (`computeUsage`,
`getPresence`) : supprimer les lignes les remet à zéro. Seuls trois compteurs sont **stockés** et
remis à leur valeur initiale : `nextReference` (1), `seatsAlertSent` (false), `capacityAlertLevel`
(0). L'écran (onglet Paramètres) et l'assistant IA (paire `purge_ticketing_test_bookings_*`)
appellent le même service.

## Modèle de données

```prisma
model TicketingEvent {
  // …
  /// Dernière purge des réservations de test (spec 099) : la synchronisation des écrans de
  /// terrain refuse toute opération datée d'avant.
  testPurgedAt DateTime?
}
```

Migration `20261211090000_099_ticketing_test_purge` : colonne nullable, sans reprise.

## API

| Endpoint | Méthode | Accès | Entrée | Sortie |
|---|---|---|---|---|
| `/api/ticketing/events/[id]/test-purge` | GET | `configure` | — | aperçu `{ counts, amounts, bookings[], resets, confirmText, fingerprint, purgeable, reason? }` |
| `/api/ticketing/events/[id]/test-purge` | POST | `configure` | `{ fingerprint, confirmText }` | `{ counts }` |

- `confirmText` attendu = le nom court (`slug`) de l'événement, comparé sans tenir compte de la
  casse ni des espaces autour (400 sinon).
- Empreinte différente ⇒ 409 « Les données ont changé : refaites l'aperçu ».
- Événement `ARCHIVED` (clôturé) ou déjà purgé par la conservation (`purgedAt`) ⇒ 409.
- Rien à purger ⇒ 400.
- Préfixe `/api/ticketing` déjà déclaré au manifeste. `contract.ts` voisin, `npm run openapi`.

## Services / logique métier

`src/modules/ticketing/services/test-purge.ts`, exporté par l'index :

- `previewTestPurge(eventId)` : comptes (réservations, participants, options réservées, options
  remises, paiements et total confirmé, passages dont équipe, ventes sur place et total),
  réservations (référence, contact, nombre de participants, date), `purgeable` + raison,
  `confirmText` (slug), `fingerprint` (SHA-256 des comptes, de `nextReference` et des dernières
  dates de création/réception de chaque table).
- `purgeTestBookings(eventId, actorId, { fingerprint, confirmText })` :
  1. dans `prisma.$transaction` : **verrou** de la ligne de l'événement (`update` de
     `updatedAt` en premier, comme la création de réservation, qui sérialise les deux) ;
  2. relit l'état, refuse si non purgeable, si `confirmText` ne correspond pas, ou si l'empreinte
     diffère ;
  3. `deleteMany` dans l'ordre : ventes sur place, passages, paiements, options réservées,
     participants, réservations (tous filtrés par `eventId`) ;
  4. `update` de l'événement : `nextReference: 1`, `seatsAlertSent: false`,
     `capacityAlertLevel: 0`, `testPurgedAt: now` ;
  5. `logAudit` (`DELETE`, `TicketingEvent`, `{ testPurge: counts }`), nombres seulement.
- **Synchronisation** (`sync.ts`) : `applyOperations` lit `testPurgedAt`. Toute opération datée
  (`scannedAt` corrigé) avant cette date est **rejetée** (« Antérieure à la remise à zéro »).
  Les opérations sans date (`receipt`) visent une réservation supprimée et sont déjà rejetées.

## UI / composants

- `SettingsTab` (onglet « Paramètres », visible avec `configure`) : section « Remise à zéro »
  en bas de page, avec un bouton `secondary` « Purger les réservations de test ».
- `TestPurgeDialog` (nouveau, `_components/`) : charge l'aperçu à l'ouverture (`Skeleton`).
  - **Contenu :** `Alert` `warning` (« Toutes les réservations de l'événement… ») ; liste des
    éléments supprimés avec leurs nombres ; compteurs remis à zéro ; ce qui est conservé ; liste
    repliable des réservations.
  - **Confirmation :** champ « Recopiez <slug> pour confirmer » ; bouton `danger` « Purger les
    réservations », actif seulement si le texte correspond.
  - **Cas particuliers :** rien à purger ⇒ message, sans bouton de confirmation ; refus 409 ⇒
    message et « Refaire l'aperçu ».
  - **Après la purge :** `Toast` de succès et `router.refresh()`.
- Guide (`GuideContent`, Billetterie) et fiche de l'assistant (`knowledge/`) : une phrase.

## MCP

`src/app/api/mcp/_actions/ticketing.ts` : `eventAction({ action: "purge_ticketing_test_bookings",
role: "configure", … })`.

- **`prepare` :** lignes de l'aperçu, avec les nombres, les références et le texte à recopier.
  Aucun nom ni coordonnée.
- **`state` :** l'empreinte de l'aperçu.
- **`execute` :** `purgeTestBookings` avec l'empreinte et le `confirmText` de l'aperçu. La
  confirmation explicite de la personne passe par le jeton à usage unique, et les instructions
  du serveur l'exigent.

L'action entre dans `TICKETING_ACTIONS`. Le prédicat d'audience reste `ticketing` ; les droits
sont revérifiés à l'appel.

## Décisions & alternatives écartées

- **Choix** : réutiliser `configure` (Organisateur, `ticketing:manage` implicite) — *Pourquoi* :
  c'est exactement la population décidée, sans toucher à `EVENT_ACTIONS`.
- **Choix** : empreinte + recopie du nom court — *Pourquoi* : « on ne supprime jamais ce qu'on n'a
  pas montré » et confirmation distincte d'un simple clic ; même mécanisme que les actions MCP.
- **Choix** : `testPurgedAt` pour la synchronisation — *Pourquoi* : seul moyen fiable d'empêcher un
  appareil hors ligne de recréer passages d'équipe, comptages manuels, ventes et entrées sur
  place (ces cibles survivent à la purge).
- **Écarté** : s'appuyer sur la cascade de suppression des réservations — *Raison* : ventes sur
  place et passages d'équipe n'en dépendent pas ; des `deleteMany` explicites disent tout.
- **Écarté** : réutiliser la purge de conservation (`purgedAt`) — *Raison* : elle anonymise un
  événement clôturé et le fige ; ici l'événement continue.
- **Écarté** : nouvelle action `EVENT_ACTIONS.purge` — *Raison* : identique à `configure`.

## Risques & points d'attention

- Purge pendant une inscription en cours : sérialisée par le verrou de ligne ; l'inscription
  passe avant (empreinte changée ⇒ refus) ou après (elle prend la référence n° 1).
- Liens de réservation/billet des testeurs : la réservation n'existe plus ⇒ réponse « introuvable »
  existante.
- Écrans hors ligne : l'instantané en cache garde des billets supprimés jusqu'au prochain
  rafraîchissement ; un scan est alors refusé à la synchronisation (déjà le cas d'un billet annulé).

## Stratégie de tests

- Service (Vitest, `prismaMock`) :
  - aperçu chiffré ;
  - refus : archivé, déjà purgé, rien à purger, texte faux, empreinte changée ;
  - ordre des suppressions et remise des compteurs ;
  - audit sans donnée personnelle.
- Synchronisation : opération datée d'avant `testPurgedAt` rejetée, d'après acceptée.
- Route : garde `configure` (403), validation, délégation.
- MCP : aperçu sans nom, confirmation qui appelle le service.
- `typecheck`, `lint`, `lint:boundaries`, `test`, `openapi`, `build`.
