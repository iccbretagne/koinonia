# ADR-0040 — Interface 2.0 : deux présentations dans une même application, derrière un drapeau

- **Statut** : Proposé
- **Date** : 2027-01-02

## Contexte

La refonte de l'interface (release 2.0, spec 106) change l'accueil, la navigation mobile et la mise en
forme des écrans les plus utilisés. Elle doit être essayée sur l'instance de démo par de vrais
responsables avant toute bascule, pendant que la production continue de recevoir des corrections.
Le contenu, les adresses, les API et les droits ne changent pas.

Alternatives :

1. **Branche longue `v2`** : deux bases de code à réconcilier à chaque correction, divergence sûre.
2. **Adresses séparées (`/v2/...`)** : double la table des routes et casse les liens des notifications.
3. **Une application, deux présentations, un drapeau.**

## Décision

Option 3.

- **Drapeau d'instance coupé par défaut** : `NEXT_PUBLIC_UX_V2=true` (posé au build par
  `deploy-staging.yml` pour la cible `demo` seulement) ou `UX_V2=true` dans le `.env` du serveur.
- Sur une instance où il est actif, **chacun peut revenir** à l'interface actuelle sur son appareil
  (cookie `koinonia-ui=classic`, menu du compte). Le cookie ne peut pas activer la 2.0 ailleurs.
- **Un seul point de lecture** par côté : `isUxV2()` (serveur), `useUx()` (client).
- La 2.0 **ne décide d'aucun droit** : elle range les pages que `buildSpaces` a déjà autorisées, et
  ses écrans appellent les routes, services et gardes existants. Le code métier n'est pas dupliqué ;
  un composant garde sa logique et change seulement son rendu (ex. `PlanningGrid`).
- L'ordre de l'accueil est une donnée de présentation (`home_layout_settings`), jamais un droit.

## Conséquences

- Les écrans touchés portent deux rendus. C'est acceptable **pour un temps** : à l'adoption, l'ancien
  rendu et le drapeau sont supprimés ; à l'abandon, `src/lib/ux-v2`, `src/components/v2` et les
  fichiers `*V2.tsx` partent ensemble.
- Toute correction d'un écran double doit être vérifiée dans les deux présentations.
- Un test garantit qu'aucune page de la navigation ne disparaît du menu 2.0.
