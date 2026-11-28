# Tâches — Raccourcis de l'Accueil adaptés au rôle

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : À faire

> Tâches **ordonnées** et **vérifiables**, un seul lot (une PR vers `main`). Les tâches `[P]` sont
> parallélisables. **[M]** = mécanique, **[J]** = jugement.

## Prérequis

- [ ] Branche `feat/raccourcis-accueil` depuis la spec validée.
- [ ] **Aucune migration Prisma**, aucune route ni API nouvelle.

## Logique

- [ ] **T1** [J] — `rolesByPriority(churchRoles, churchId, isSuperAdmin)` dans `src/lib/roles.ts`,
      `primaryRole` réécrit dessus. *(fichiers : `src/lib/roles.ts`, `src/lib/__tests__/roles.test.ts`)*
      **Fait quand** : tests `primaryRole` inchangés et verts, ordre testé.
- [ ] **T2** [J] — `src/lib/home-shortcuts.ts` : catalogue (adresses, descriptions, icônes),
      `ROLE_SHORTCUTS`, `TEAM_SHORTCUTS`, `QUEUE_SHORTCUTS`, `homeShortcuts(input)` (résolution
      par la navigation et la recherche, exclusions barre du bas et files non vides, dédoublonnage,
      six au plus). **Fait quand** : fonction pure, sans import de module.
- [ ] **T3** [M] — `loadNavigationInputOnce` (mémorisé par requête) ; le layout l'utilise.
      *(fichiers : `src/lib/navigation-input.ts`, `src/app/(auth)/layout.tsx`)*
      **Fait quand** : `layout-props.test.ts` inchangé.
- [ ] **T4** [J] — `src/app/(auth)/accueil/home-teams.ts` : prédicats d'équipe calculés une fois
      (fonctions des départements, navette, gestionnaire de campagne, rôle d'événement).

## UI

- [ ] **T5** [J] — `HomeShortcuts.tsx` (section déplacée + rendu différé sur la promesse des
      files) ; `TodoBlock` accepte la promesse ; `page.tsx` retire `shortcutsFor` et « Mon profil ».
      **Fait quand** : vue pastorale intacte, cibles ≥ 44 px, pas de défilement horizontal.

## Tests

- [ ] **T6** [J] — `src/lib/__tests__/home-shortcuts.test.ts` : neuf rôles, cumuls, équipes,
      module désactivé, files, six au plus, aucun doublon, pas de « Mon profil », libellés.
- [ ] **T7** [J] — Chaque adresse produite passe `enforcePageGate` pour son rôle.
- [ ] **T8** [M] — Instantanés de l'Accueil mis à jour et relus. *(fichier :
      `src/app/(auth)/accueil/__tests__/page.test.ts`)*

## Documentation

- [ ] **T9** [P] [M] — Fiche KB-002 (`src/modules/assistant/knowledge/prise-en-main.ts`), guide
      (`src/components/GuideContent.tsx`), paragraphe « Accueil » de `CLAUDE.md`.

## Vérification

- [ ] **T10** [M] — `npm run typecheck`, ESLint sur les fichiers modifiés, `npm run
      lint:boundaries`, `npx vitest related --run` + tests de navigation et de l'Accueil.
