# Plan — spec 106

Décision structurante : [ADR-0040](../../docs/adr/0040-interface-2-derriere-un-drapeau.md).

| Partie | Où |
|---|---|
| Drapeau, responsabilités, gestes, barre du bas, disposition | `src/lib/ux-v2/` (pur, testé) |
| Composants propres à la 2.0 | `src/components/v2/` |
| Accueil | `(auth)/accueil/HomeV2.tsx`, `home-v2-data.ts`, `ajuster/` |
| Disposition | table `home_layout_settings`, `PUT`/`DELETE /api/home-layout` |
| Planning | `planning/departements/DepartmentPlanningV2.tsx`, rendu 2.0 de `PlanningGrid` |
| Disponibilités | `planning/disponibilites/EventAnswerV2.tsx` |
| Événements | `evenements/gestion/EventListV2.tsx` |
| Listes | `CompactRows` (STAR, discipolat), lignes repliées de `DataTable` sur téléphone |

Aucune nouvelle permission, aucune route métier nouvelle hors disposition de l'accueil.
