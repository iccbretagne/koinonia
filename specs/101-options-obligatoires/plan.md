# Plan — 101 Choix obligatoires et conditionnels des options de billetterie

## Diagnostic (cause racine)

Deux défauts, pas un seul :

1. **Affichage** (`src/components/ticketing/OptionField.tsx`) : une option `CHOICE` seule est un
   `Select` dont le `placeholder` vaut toujours « Aucun » ; un groupe (`ChoiceGroup`) ajoute
   toujours un bouton radio `NONE` « Aucun ». Rien ne distingue une option obligatoire.
2. **Modèle et validation** : `TicketingOption` n'a aucune notion d'obligation ni de dépendance.
   `planSelections` (`services/rules.ts`) contrôle uniquement **ce qui est envoyé** (option
   active, portée, doublon, groupe, plat ouvert) : un panier incomplet est accepté par
   `createBooking`, `updateOptions` et `addParticipant`. Masquer « Aucun » ne suffirait donc pas.

## Modèle

`ticketing_options` : deux colonnes, valeurs par défaut neutres (migration non destructive,
aucune réécriture des données, comportement historique conservé) :

- `required BOOLEAN NOT NULL DEFAULT false`
- `dependsOn JSON NULL` : identifiants d'options (« l'une de »), `null` = toujours proposée.

JSON plutôt qu'une table de liaison : liste courte (≤ 30 options par événement), lue avec
l'option, jamais interrogée seule ; l'intégrité est tenue par la validation d'écriture.

## Règles pures partagées (`@/modules/ticketing/schemas`)

Importées par le formulaire public **et** par le serveur (une règle ne s'écrit qu'une fois) :

- `applicableOptionIds(options, selected)` : active, et sans condition ou l'une de ses conditions
  choisie **et** elle-même proposée (chaînes).
- `pruneSelected(options, selected)` : retire, jusqu'à stabilité, les choix devenus non proposés.
- `missingRequired(options, selected)` : unités (option seule ou groupe) obligatoires,
  proposées, sans choix.
- `dependencyError(options)` : premier défaut du paramétrage (inconnue, elle-même, autre
  portée, même groupe, boucle), `null` sinon.

## Serveur

- `planSelections(holder, selections, options, who?)` vérifie en plus : option choisie mais non
  proposée ⇒ 400 « Pour X : « Dessert » n'est proposé qu'avec … » ; obligation manquante ⇒ 400
  « Pour X : choix requis pour « Dessert » ». `who` = prénom et nom du participant, sinon
  « participant n », ou « la réservation ». Les trois appels (`createBooking`, `updateOptions`,
  `addParticipant`) passent `who` ; tout est vérifié avant la création, donc avant tout paiement.
- `createOption`/`updateOption` (`services/events.ts`) : `checkDependencies` relit les options
  de l'événement, applique le changement et appelle `dependencyError`. `required` d'une option
  groupée est **propagé** au groupe (une seule question) ; une option qui rejoint un groupe en
  prend le réglage, sauf `required` fourni explicitement.
- `deleteOption` : refusée si une autre option en dépend.
- `getPublicEvent`, `getEventDetail`, `ruleOptions` exposent `required` et `dependsOn` (les
  identifiants d'options inactives sont conservés : jamais satisfaits, l'option dépendante ne
  s'affiche pas).

## Interface

- `OptionList` calcule les options proposées pour le porteur, n'affiche qu'elles et nettoie les
  choix devenus non proposés à chaque changement (total recalculé par le parent).
- Option obligatoire : « (obligatoire) » au libellé ; `Select` sans « Aucun » une fois choisi
  (« Choisir… » tant que rien n'est choisi, jamais de présélection) ; groupe sans radio « Aucun ».
- `BookingForm` et `ReservationClient` refusent l'envoi tant que `missingRequired` n'est pas vide,
  avec le même message que le serveur.
- `OptionsTab` (administration) : case « Choix obligatoire » et liste à cocher « Proposée
  seulement si l'une de ces options est choisie » (options du même porteur, hors groupe) ;
  pastilles « Obligatoire » et « Si : … » sur la fiche.

## Assistant IA, export, duplication

- `ticketing_event` rend `required` et `dependsOn`.
- `edit_ticketing_option_*` accepte `required` et `dependsOn` (identifiants de `ticketing_event`) ;
  l'aperçu nomme les options au lieu des identifiants. Confirmation explicite inchangée.
- Export JSON : `required` et `dependsOn` (clés `oN`), **facultatifs** à l'import (anciens exports
  valides) ; `createFromContent` crée les options puis pose les conditions une fois toutes les
  options créées. Duplication et import passent par ce même chemin.

## Contrats d'API et OpenAPI

`optionSchema` gagne `required` et `dependsOn` ⇒ `npm run openapi`.

## Hors périmètre / limites

Voir spec. Pas d'ADR : décision locale au module billetterie, réversible (deux colonnes).

## Déploiement et retour arrière

- Migration additive ; un retour à la version précédente ignore simplement les deux colonnes.
- Après déploiement : paramétrer la Nuit de la Traversée (procédure dans `tasks.md`).
