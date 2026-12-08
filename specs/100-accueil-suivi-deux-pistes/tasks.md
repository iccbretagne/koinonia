# Tâches — Accueil et suivi des nouveaux arrivants et des nouveaux convertis

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : En cours

## Prérequis

- [x] Branche créée : `feat/accueil-suivi-deux-pistes`
- [ ] Migration Prisma générée

## Tâches

### 0. Lot 0 — correctif immédiat (PR séparée vers `main`)

- [ ] **T0** — Page du suivi MSDP : coordonnées, liens « Dossier d'accueil » et « Parcours » selon les droits *(fichier : `src/app/(auth)/pastoral/suivi/convertis/[id]/page.tsx`)*

### 1. Données & migration

- [ ] **T1** — Schéma : `integrationTrack`, `firstVisit`, `intentionOther`, `familiesExplainedAt`, `OTHER`, partage au berger, formations et assiduité, suppression PCNC, `IntegrationFormDraft` + migration *(fichier : `prisma/schema.prisma`)*
- [ ] **T2** [P] — Fonction de département `FORMATION` *(fichiers : `src/lib/department-functions.ts`, écran des fonctions)*

### 2. Logique métier

- [ ] **T3** — `openTracks` (pur) + création de dossier *(fichier : `src/modules/integration/services/tracks.ts`)*
- [ ] **T4** — Étape `explain` dans la machine à états *(fichier : `family-state.ts`)*
- [ ] **T5** — Brouillons du formulaire (création, mise à jour, envoi, purge, entonnoir) + tâche cron *(fichier : `services/drafts.ts`)*
- [ ] **T6** — Accueil du dimanche : événements du jour, comptage dans le CR, formulaires du jour *(fichier : `services/welcome.ts`)*
- [ ] **T7** — Partage du suivi MSDP au berger ; parcours rattaché au démarrage manuel *(fichier : `care/services/followups.ts`)*
- [ ] **T8** — Droits de la fiche *(fichier : `dossiers/[id]/_access.ts`)*

### 3. API

- [ ] **T9** — Brouillons publics + envoi enrichi *(fichiers : `api/integration/drafts/**`, `api/integration/requests/**`)*
- [ ] **T10** — Accueil du dimanche *(fichiers : `api/integration/welcome/**`)*
- [ ] **T11** — Saisie rapide MSDP + recherche *(fichiers : `api/integration/convertis/**`)*
- [ ] **T12** — Formations et assiduité *(fichier : `api/integration/parcours/[id]/training`)*
- [ ] **T13** — Partage au berger *(fichier : `api/care/followups/[id]/share`)*

### 4. UI

- [ ] **T14** — Fiche à deux pistes (ordinateur + téléphone) *(fichiers : `dossiers/[id]/*`)*
- [ ] **T15** — Redirection du suivi MSDP vers la fiche *(fichier : `pastoral/suivi/convertis/[id]/page.tsx`)*
- [ ] **T16** [P] — Accueil du dimanche *(fichier : `personnes/integration/accueil/*`)*
- [ ] **T17** [P] — Nouveaux convertis + saisie rapide *(fichiers : `personnes/integration/convertis/*`)*
- [ ] **T18** [P] — Supervision *(fichier : `personnes/integration/supervision/*`)*
- [ ] **T19** — Formulaire public par étapes *(fichiers : `src/app/rejoindre/[churchSlug]/*`)*
- [ ] **T20** — Navigation : bloc Intégration, Portail des nouveaux, Soins pastoraux, raccourcis *(fichiers : `navigation*.ts`, `paths.ts`, `home-shortcuts.ts`, `pastoral/suivi/page.tsx`)*
- [ ] **T21** — Statistiques : arrêts du formulaire *(fichier : `personnes/integration/stats/*`)*

### 5. Tests & docs

- [ ] **T22** — Tests unitaires (droits, pistes, brouillons, comptage, transitions, routes)
- [ ] **T23** — `npm run openapi`, guide utilisateur, CLAUDE.md, CHANGELOG

## Vérification finale

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run lint:boundaries`
- [ ] `npm run test`
- [ ] Déploiement en recette (workflow Deploy Staging) et vérification
