# Tâches — Choix obligatoires et options conditionnelles (spec 098, ANO-09)

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Branche** : `feat/billetterie-options-obligatoires` (PR vers `main`)
- **Statut** : implémenté, tests verts en local ; recette et déploiement à valider

## Tâches

### 1. Modèle
- [x] **T1** — `TicketingOption.required` (défaut `false`) et `dependsOn` (JSON nullable)
      *(`prisma/schema.prisma`, migration `20261209120000_098_ticketing_option_required`, additive)*

### 2. Règles pures (partagées client/serveur)
- [x] **T2** — `readDependsOn`, `applicableOptionIds`, `pruneSelected`, `missingRequired`,
      `missingChoiceMessage`, `dependencyError` *(`src/modules/ticketing/schemas.ts`)*

### 3. Serveur
- [x] **T3** — `planSelections` : options non proposées et choix manquants refusés (400, porteur nommé)
      *(`services/rules.ts`, appelé par `createBooking`, `updateOptions`, `addParticipant`)*
- [x] **T4** — Création, modification, suppression d'option : cohérence des conditions, obligation
      commune au groupe, suppression refusée si une autre option en dépend *(`services/events.ts`)*
- [x] **T5** — Lecture publique et détail : `required`, `dependsOn` *(`services/events.ts`)*
- [x] **T6** — Export, import, duplication : règles conservées, conditions posées après création
      de toutes les options ; contrôle dès la lecture du fichier *(`services/exchange.ts`, `eventExportSchema`)*

### 4. Interface
- [x] **T7** — Formulaire public et gestion de réservation : options non proposées masquées et
      retirées d'office, « (obligatoire) », plus de « Aucun » ni de présélection, contrôle avant envoi
      *(`OptionField.tsx`, `BookingForm.tsx`, `ReservationClient.tsx`)*
- [x] **T8** — Administration : bloc « Quand la proposer et l'exiger », pastilles « Obligatoire » / « Si : … »
      *(`OptionsTab.tsx`)*

### 5. MCP
- [x] **T9** — `ticketing_event` restitue les règles ; `edit_ticketing_option_*` les accepte et les
      montre en libellés ; export/import/duplication les comptent *(`_actions/ticketing.ts`, `event-transfer.ts`)*

### 6. Documentation
- [x] **T10** — OpenAPI régénéré, CLAUDE.md, `docs/database.md`, guide, fiche assistant KB-198, CHANGELOG

## Correspondance des tests de l'ANO-09

| ID | Test | Fichier |
|---|---|---|
| T01, T02 | sans repas, rien n'est exigé | `required-options.test.ts` |
| T03–T07 | paniers valides et totaux (20, 20, 20, 25, 5 €) | `required-options.test.ts` |
| T08, T09 | dessert / consommation manquants refusés | `required-options.test.ts` |
| T10, T11 | dessert / consommation sans repas refusés | `required-options.test.ts` |
| T12, T13 | nettoyage des dépendances, passage classique → poisson | `required-options.test.ts` (règles pures du formulaire) |
| T14 | deux repas du même groupe refusés | `required-options.test.ts` |
| T15, T16 | participants indépendants, total 70 € | `required-options.test.ts` |
| T17 | requête forgée : 400 | `required-options.test.ts` |
| T18 | plat fermé refusé | `required-options.test.ts` |
| T19 | ancien événement / ancien export inchangés | `required-options.test.ts`, `exchange.test.ts` |
| T20 | billets et réservations existants | `booking.test.ts`, `routes.test.ts` (inchangés, verts) ; aucune lecture de billet ne dépend des nouvelles colonnes |
| T21 | inscriptions fermées | `booking.test.ts` (existant) |
| T22, T23 | « Aucun » absent si obligatoire, présent sinon | `required-options.test.ts` (règles) ; `OptionField.tsx` à vérifier en recette |
| T24 | paramétrage par MCP et par l'écran | `ticketing-actions.test.ts`, `required-options-admin.test.ts` |
| T25 | export puis import, duplication | `exchange.test.ts` |

## Paramétrage de la Nuit de la Traversée 2027 (après déploiement, sur validation)

Aucune donnée n'est modifiée par le déploiement : ce paramétrage est à faire par l'organisateur,
dans l'onglet « Options » de l'événement (ou par l'assistant, `edit_ticketing_option`, aperçu puis
confirmation).

1. « Dessert du repas adulte » : cocher **Choix obligatoire** ; **Proposer seulement si** :
   « Repas adulte classique » et « Repas adulte poisson ».
2. « Consommation du repas après le programme » (groupe « Mode de consommation ») : cocher
   **Choix obligatoire** ; **Proposer seulement si** : « Repas adulte classique », « Repas adulte
   poisson » et « Repas enfant ».
3. Repas adulte (groupe) et repas enfant : laisser facultatifs.
4. Vérifier sur le formulaire public (aperçu, sans réserver) : sans repas, ni dessert ni mode de
   consommation ; avec un repas adulte, les deux apparaissent sans « Aucun ».

Ne pas toucher aux tarifs, au visuel des billets, aux illustrations, au site ni au statut des
inscriptions.

## Retour arrière

Migration additive (deux colonnes avec défaut). Revenir à la version précédente de l'application
suffit : les colonnes sont ignorées. Les supprimer n'est pas nécessaire ; si besoin :
`ALTER TABLE ticketing_options DROP COLUMN dependsOn, DROP COLUMN required;`
