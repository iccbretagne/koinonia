# Plan technique — Raccourcis de l'Accueil adaptés au rôle

- **Spec associée** : `./spec.md` (Validée)
- **ADR** : aucune (décision propre à la feature, appuyée sur ADR-0033 et la spec 092)
- **Statut** : Brouillon
- **Mis à jour le** : 2026-11-28

> Ce plan traduit la spec en **approche technique** conforme à `../constitution.md`. Un seul lot,
> une seule PR vers `main`. Aucune adresse, aucun droit, aucune route ne change.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : la règle de sélection est une fonction pure de `src/lib`
  (`home-shortcuts.ts`), sans import de module. Les prédicats d'équipe sont lus dans
  `src/app/(auth)/accueil/` par les index et gardes existants (`@/modules/shuttle`) et une requête
  Prisma en lecture seule, comme `src/app/api/assistant/_viewer.ts`.
- [x] **Sécurité** : aucune garde n'est touchée. Un raccourci d'écran n'est produit que si
  l'écran figure déjà dans la navigation de la personne (`buildSpaces`, mêmes droits que la barre
  latérale) ; un raccourci d'action que si la recherche le propose déjà (`paletteActions`). Le
  seul écran hors navigation (Audio › Production) exige en plus l'appartenance à l'équipe de
  captation, la règle même de `requireAudioAccess`. `churchId` jamais optionnel.
- [x] **Permissions** via `rolePermissions` ; aucune matrice ne change.
- [x] **Validation Zod** : aucune mutation.
- [x] **Migration Prisma** : aucun changement de schéma.
- [x] **UI** : la section reprend les classes de la section actuelle (tokens sémantiques,
  `min-h-16` ≥ 44 px, grille sans défilement horizontal) ; `SkeletonList` pour l'attente.

## Approche générale

Tout ce qu'il faut est déjà calculé par la spec 092 ; on le **réutilise sans le recopier** :

| Besoin | Source réutilisée |
|---|---|
| Écrans ouverts à la personne, avec leur libellé de navigation | `buildSpaces(loadNavigationInput(…))` |
| Rôle principal et ordre des rôles | `PRIMARY_ROLE_ORDER` / `primaryRole` (`src/lib/roles.ts`) |
| Destinations de la barre du bas | `bottomDestinations(spaces, { role })` |
| Actions fréquentes (libellé, adresse) | `paletteActions(nav)` de la recherche |
| Files « À traiter » et leur compte | `loadTodoQueues` (`accueil/TodoBlock.tsx`) |

Une fonction pure `homeShortcuts(input)` (`src/lib/home-shortcuts.ts`) assemble la liste :

1. **Candidats, dans l'ordre** : la ligne du rôle principal (tableau de la spec,
   `ROLE_SHORTCUTS`), puis, pour chaque autre rôle de l'église courante dans l'ordre de priorité,
   les destinations de **sa** barre du bas (`ROLE_DESTINATIONS`) suivies de sa ligne, puis les
   équipes (`TEAM_SHORTCUTS` : Navette, Candidatures, Audio › Production, Communication &
   Production, Dossiers d'intégration, Billetterie, Questionnaires).
2. **Résolution** : un raccourci d'écran prend l'adresse et le **libellé de la page de
   navigation** correspondante ; absent de la navigation ⇒ écarté (module désactivé, droit
   manquant, équipe absente). Un raccourci d'action prend le libellé et l'adresse de l'action de
   la recherche ; absent de la recherche ⇒ écarté.
3. **Exclusions** : écran d'une destination de la barre du bas (même chemin) ; écran d'une file
   « À traiter » **non vide** (table explicite `QUEUE_SHORTCUTS`, clé de file → raccourci) ;
   doublon de clé ou d'adresse.
4. Au plus **six**.

L'Accueil appelle cette fonction ; la section n'apparaît pas si la liste est vide. Le libellé
« Mon profil » disparaît de la liste (il n'est plus candidat).

### Pas de requête de plus par raccourci

- **Navigation** : le layout et l'Accueil appellent `loadNavigationInputOnce`, enveloppe de
  `loadNavigationInput` mémorisée **par requête** (`cache` de React, clé `utilisateur|église|vue
  pastorale`) : un seul calcul pour le layout et la page.
- **Files « À traiter »** : la page lance `loadTodoQueues` une fois et passe la même promesse au
  bloc « À traiter » et aux raccourcis ; les deux restent rendus en différé (`Suspense`), le reste
  de l'Accueil n'attend pas. La décision d'afficher la colonne se prend sur les candidats sans
  les files (les files ne font que retirer).
- **Équipes** (`accueil/home-teams.ts`, calculées une fois par affichage) : une requête sur les
  fonctions des départements de la personne (`CAPTATION_AUDIO`, `PHOTOS`, `PRODUCTION_MEDIA`,
  `VIE_DES_STAR`, `INTEGRATION`, `MSDP`, comme `teamPredicates` de l'assistant) ;
  `getShuttleAccess(…).member` seulement si « Navette » est dans la navigation ; un `count` des
  gestionnaires de campagne seulement si « Questionnaires » y est et sans `campaigns:manage`. Le
  rôle d'événement de billetterie se déduit sans requête : « Billetterie » dans la navigation
  sans `ticketing:manage`.

## Décisions

1. **Actions et barre du bas** : la règle « pas de doublon avec la barre du bas » s'applique aux
   écrans. Une action reste proposée même si son écran est dans la barre (« Nouvelle saisie de
   trésorerie » avec « Trésorerie » dans la barre : scénario principal de la spec). Deux
   raccourcis sont des doublons s'ils ont la même clé ou la même adresse complète.
2. **Barre du bas d'un espace** : on compare l'adresse de la destination (Événements → Calendrier
   de l'église, Personnes → STAR, Planning → grille des départements), pas tout l'espace : sinon
   « Gérer les événements » et « Comptes rendus » de l'Admin disparaîtraient, contre le tableau.
3. **Rôles secondaires** : leur barre du bas d'abord (c'est leur travail principal, absent de la
   barre de la personne : « Discipolat » du Faiseur de disciples chez un Ministre), puis leur
   ligne.
4. **Files ↔ écrans** : table explicite (`secretariat` → Traitement des demandes,
   `accounting-*` → Demandes comptables, `care` → Suivi pastoral, `ticketing` → Billetterie,
   `campaigns` → Questionnaires, `serving` → Candidatures). La file des remplacements ne couvre
   aucun raccourci (son écran est celui d'un service).
5. **Libellés** : ceux de la navigation (`NavPage.label`), y compris « Statistiques » (Finances) ;
   Audio › Production, hors navigation, prend « Audio · Production » (libellés du registre
   `SCREEN_META`). Une description courte par raccourci, fixée dans `home-shortcuts.ts`.
6. **Billetterie (rôle d'événement)** : approximation sans requête, « Billetterie » visible sans
   `ticketing:manage` ⇒ titulaire d'un rôle d'événement (c'est l'unique autre voie de
   `isTicketingVisible`).

## Écarts au tableau de la spec (aucun droit ajouté)

- **Reporter — « Gérer les événements (lecture) »** : l'écran exige `events:manage`, que le
  Reporter n'a pas (garde de page) ; il n'est donc jamais produit. Reste « Mes demandes ».
- **Référent soins pastoraux, Faiseur de disciples** : « Agenda des pasteurs », « Calendrier de
  l'église » et « Mon planning » demandent `agenda:view`, `events:view` ou `planning:view`, que
  ces rôles n'ont pas seuls ; ils n'apparaissent qu'en cumul (équipe Protocole, rôle STAR…).

## Fichiers

| Fichier | Changement |
|---|---|
| `src/lib/home-shortcuts.ts` | nouveau : catalogue, tableaux par rôle et par équipe, `homeShortcuts` |
| `src/lib/roles.ts` | `rolesByPriority` (rôles de l'église dans l'ordre), réutilisé par `primaryRole` |
| `src/lib/navigation-input.ts` | `loadNavigationInputOnce` (mémorisé par requête) |
| `src/app/(auth)/layout.tsx` | appelle `loadNavigationInputOnce` |
| `src/app/(auth)/accueil/home-teams.ts` | nouveau : prédicats d'équipe, une fois par affichage |
| `src/app/(auth)/accueil/HomeShortcuts.tsx` | nouveau : section (déplacée de `page.tsx`) et rendu différé |
| `src/app/(auth)/accueil/TodoBlock.tsx` | accepte la promesse des files déjà lancée |
| `src/app/(auth)/accueil/page.tsx` | retire `shortcutsFor`, assemble l'entrée de `homeShortcuts` |
| tests | `home-shortcuts.test.ts` (rôles, cumul, équipes, modules, exclusions, gardes de page), `page.test.ts` (instantanés), `roles.test.ts` |
| docs | fiche KB-002 de l'assistant, `GuideContent.tsx` (Accueil), `CLAUDE.md` (Accueil) |

## Tests

- **Unitaires** (`src/lib/__tests__/home-shortcuts.test.ts`) : les neuf rôles principaux (tableau
  moins barre du bas), cumul Ministre + Faiseur de disciples et Admin + Comptable, STAR sans fiche
  liée, STAR de l'équipe Navette, chaque équipe présente/absente, module désactivé (le suivant
  prend la place), files vides/non vides, au plus six, aucune adresse en double, jamais « Mon
  profil », libellé = navigation, action = recherche.
- **Gardes** : pour chaque rôle, chaque adresse produite passe `enforcePageGate`
  (`(auth)/page-gates.ts`), avec les permissions de `rolePermissions` et les équipes du cas.
- **Instantanés** de l'Accueil mis à jour et relus (plus de « Mon profil »).

## Risques

- `cache` de React ne mémorise que dans un rendu serveur : hors requête (tests), il appelle la
  fonction à chaque fois, sans effet de bord.
- Les raccourcis attendent les files « À traiter » : ils s'affichent avec le bloc, derrière un
  squelette, sans retarder le reste de la page.
