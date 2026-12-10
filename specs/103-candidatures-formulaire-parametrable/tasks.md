# Tâches — Formulaire de candidature au service paramétrable par église

- **Spec** : `./spec.md` · **Plan** : `./plan.md`
- **Statut** : Terminé

> Tâches **ordonnées** et **vérifiables**, regroupées par lot du plan (une sous-PR par lot vers
> `feat/candidatures-formulaire-parametrable`). Les tâches `[P]` sont parallélisables.

## Prérequis

- [x] Branche créée : `feat/candidatures-formulaire-parametrable`
- [x] Migration Prisma générée (`…_103_candidatures_formulaire_parametrable`)

## Tâches

### Lot 1 — Moteur de formulaires partagé

- [x] **T1** — Déplacer le moteur (`parseAnswers`, `displayValue`, types) et les helpers de
      condition (`matchesCondition`, `visibleQuestionIds`, `AnswerValue`, `RegistrationValue`)
      vers `src/lib/form-engine/` ; `forms/services/engine.ts` et `forms/schemas.ts` les
      ré-exportent sans changement de comportement *(fichiers : `src/lib/form-engine/engine.ts`,
      `src/lib/form-engine/conditions.ts`, `src/modules/forms/services/engine.ts`,
      `src/modules/forms/schemas.ts`)*
- [x] **T2** — Ajouter au moteur `config.maxLength` (texte, email, téléphone), `config.pastOnly`
      (date ≤ aujourd'hui) et le type `ADDRESS` (objet rue/CP/ville/pays, `displayValue` « rue, CP
      ville, pays ») ; le constructeur 079 ne le propose pas (`QUESTION_TYPES` inchangé) *(fichiers : `src/lib/form-engine/engine.ts`,
      `src/app/(auth)/evenements/formulaires/[id]/FormEditor.tsx`)*
- [x] **T3** — Tests du moteur : les tests existants restent verts ; nouveaux cas `maxLength`,
      `pastOnly`, `ADDRESS` *(fichier : `src/lib/form-engine/__tests__/engine.test.ts`)*

### Lot 2 — Éditeur de question partagé

- [~] **T4** — *Abandonnée (voir plan, « Décisions »)* — Extraire `QuestionCard` et `ConditionEditor` de `FormEditor.tsx` vers
      `src/components/forms/QuestionEditor.tsx` (props `extras`, `locked`) ; `FormEditor` les
      réutilise sans changement visible *(fichiers : `src/components/forms/QuestionEditor.tsx`,
      `src/app/(auth)/evenements/formulaires/[id]/FormEditor.tsx`)*

### Lot 3 — Données, version 0 et lecture des fiches

- [x] **T5** — Schéma : `ServingForm`, `ServingFormVersion`, `ServingApplication.formVersionId` +
      `answers`, colonnes de l'ancienne fiche nullables ; relations `Church`/`User`
      *(fichier : `prisma/schema.prisma`)*
- [x] **T6** — Migration SQL avec reprise `answers = JSON_OBJECT(…)` (clés stables, `NULL` omis,
      booléens JSON, dates `%Y-%m-%d`, adresse en objet) *(fichier :
      `prisma/migrations/…_103_candidatures_formulaire_parametrable/migration.sql`)*
- [x] **T7** — Schéma pur de la définition (`servingFormDefinitionSchema`, types, bornes) et règles
      structurelles `validateServingFormDefinition` (rôles, types imposés, obligatoires, clés,
      conditions antérieures, types interdits) *(fichiers : `src/modules/serving/form-schema.ts`,
      `src/modules/serving/schemas.ts`)*
- [x] **T8** — `DEFAULT_SERVING_FORM` (version 0, parité exacte avec `ServingForm.tsx`,
      `ApplicationAnswers.tsx`, `pdf.tsx`) *(fichier : `src/modules/serving/services/default-form.ts`)*
- [x] **T9** — Règles pures : `flattenQuestions`, `identityFromAnswers`, `contactRule`,
      `mergeAnswersOnChange` *(fichier : `src/modules/serving/services/form-rules.ts`)*
- [x] **T10** — Modèle de fiche `buildApplicationSheet(definition, answers, audience)`
      (questions non posées masquées, `emptyAs`, `pdf`, libellés/titres de fiche, encart
      d'identité) *(fichier : `src/modules/serving/services/sheet.ts`)*
- [x] **T11** — PDF piloté par le modèle de fiche (même mise en page) *(fichier :
      `src/modules/serving/services/pdf.tsx`)*
- [x] **T12** — Lecture : `getApplication`, `exportApplicationPdf`, `getOwnApplication` exposent
      `sheet` (version chargée, null ⇒ version 0) *(fichiers : `services/applications.ts`,
      `services/own.ts`, `services/form.ts` pour `loadVersion`)*
- [x] **T13** — Fiche HTML rendue depuis `sheet` (PVS, département, « Mon profil ») *(fichiers :
      `src/app/(auth)/personnes/candidatures/ApplicationAnswers.tsx`, pages `[id]` et
      `/profile/candidature`)*
- [x] **T14** [P] — Tests version 0 : empreinte figée, définition valide, clés du SQL = clés de la
      constante *(fichier : `src/modules/serving/services/__tests__/default-form.test.ts`)*
- [x] **T15** [P] — Tests de parité fiche/PDF contre une copie figée de l'ancien calcul
      (candidatures complètes, partielles, sans baptême, sans église précédente, sans formations)
      *(fichiers : `__tests__/sheet.test.ts`, `__tests__/fixtures/legacy-sheet.ts`, `pdf.test.ts`)*
- [x] **T16** [P] — Tests des règles de définition et des règles pures *(fichier :
      `__tests__/form-rules.test.ts`)*

### Lot 4 — Envoi public piloté par la définition

- [x] **T17** — `submitApplication` : version vue (en ligne ou remplacée < 24 h, sinon 409
      `FORM_CHANGED`), `parseAnswers`, règle de contact, colonnes d'identité depuis les rôles,
      `answers` + `formVersionId` *(fichiers : `services/applications.ts`, `services/form.ts`)*
- [x] **T18** — Route publique : multipart `answers` (≤ 64 Ko) + `formVersion` + photo + consentement,
      erreurs par clé de question ; contrat mis à jour *(fichiers :
      `src/app/api/serving/public/[churchSlug]/route.ts`, `contract.ts`, `src/modules/serving/schemas.ts`)*
- [x] **T19** — Formulaire public rendu depuis la définition (sections, widgets actuels, `half`,
      `ADDRESS`, conditions, consentement, piège, Turnstile, succès, 409 avec réponses conservées,
      mode `preview`) *(fichiers : `src/app/servir/[churchSlug]/ServingForm.tsx`, `page.tsx`)*
- [x] **T20** — Tests d'envoi : version en ligne, remplacée < 24 h, > 24 h ⇒ 409, ni téléphone ni
      email ⇒ 400, rôles renommés, question masquée non enregistrée *(fichier :
      `__tests__/applications.test.ts`)*

### Lot 5 — Constructeur du formulaire

- [x] **T21** — Règle d'accès pure `canEditServingForm` + `ServingActor.canEditForm` +
      `requireServingFormEdit` *(fichiers : `services/access.ts`, `auth.ts`)*
- [x] **T22** — Services `getServingForm`, `saveServingFormDraft` (révision optimiste),
      `publishServingForm` (transaction, numéro, `supersededAt`), `discardServingFormDraft`, audit
      *(fichier : `services/form.ts`, index)*
- [x] **T23** — Routes `GET/PUT/POST /api/serving/form` + `contract.ts` ; `npm run openapi`
      *(fichiers : `src/app/api/serving/form/route.ts`, `contract.ts`, `docs/openapi.json`)*
- [x] **T24** — Adresse `paths.servingForm()` + lien depuis `/personnes/candidatures`
      *(fichiers : `src/lib/paths.ts`, `src/app/(auth)/personnes/candidatures/page.tsx`)*
- [x] **T25** — Écran `/personnes/candidatures/formulaire` : Construction / Aperçu, sections,
      `QuestionEditor` + extras serving (PDF, libellé de fiche, demi-largeur, rôles verrouillés),
      consentement, bandeau brouillon / en ligne, mettre en ligne, abandonner, lecture seule
      *(fichiers : `src/app/(auth)/personnes/candidatures/formulaire/page.tsx`,
      `ServingFormBuilder.tsx`)*
- [x] **T26** [P] — Tests d'accès : vrai pour Super Admin, Admin, responsable et adjoint PVS ; faux
      pour membre PVS, Ministre PVS, Secrétaire, autre responsable *(fichier :
      `__tests__/access.test.ts`)*
- [x] **T27** [P] — Tests du cycle du brouillon (révision, 409, publication, abandon, isolement)
      *(fichier : `__tests__/form.test.ts`)*
- [x] **T28** [P] — Tests de route `/api/serving/form` (403 Secrétaire, 403 écriture membre PVS,
      200 lecture) *(fichier : `src/app/api/serving/form/__tests__/route.test.ts`)*

### Lot 6 — Documentation

- [x] **T29** [P] — ADR-0038 « Formulaires versionnés par instantané » + index des ADR
      *(fichiers : `docs/adr/0038-formulaires-versionnes.md`, `docs/adr/README.md`)*
- [x] **T30** [P] — `CLAUDE.md` (module candidatures), `docs/database.md`, guide utilisateur et
      fiche de l'assistant *(fichiers : `CLAUDE.md`, `docs/database.md`, `GuideContent`,
      `src/modules/assistant/knowledge/…`)*
- [x] **T31** — Runbook de recette : comparaison côte à côte des PDF, écart accepté de l'encart
      d'identité *(fichier : `docs/deploiement/runbooks.md`)*

## Couverture des critères d'acceptation

| Critère | Tâches |
|---|---|
| Formulaire initial identique à l'actuel | T8, T14, T19 |
| Aucune différence côté candidat (église sans modification) | T8, T19 |
| PDF des candidatures antérieures équivalent | T6, T10, T11, T15, T31 |
| PDF d'une nouvelle candidature équivalent | T10, T11, T15 |
| Ajouter / modifier / réordonner / supprimer questions et sections, par église | T7, T22, T25, T27 |
| Questions d'identité non supprimables, obligatoires, libellé modifiable | T7, T16, T25 |
| Ni téléphone ni email refusé | T9, T17, T20 |
| Membre PVS non responsable en lecture seule | T21, T26, T28 |
| Brouillon, mise en ligne, abandon | T22, T25, T27 |
| Fiche ancienne inchangée après modification | T10, T12, T13, T15 |
| Question ajoutée sur la fiche et le PDF | T10, T15 |
| Question décochée absente du PDF | T10, T15 |
| Accueil : fiche STAR correcte quels que soient les libellés | T17, T20 |
| Entretien inchangé | T17 (colonnes d'identité), tests entretiens existants |
| Absent de la liste des formulaires, lecture réservée | stockage distinct (T5), T21 |
| Secrétaire sans accès | T26, T28 |
| Effacement des réponses, photo et fiche figée | T5 (réponses sur la ligne), purge existante |
| Candidatures existantes consultables et traitables | T6, T12, T15 |
| Modifications dans l'historique de l'église | T22 |

## Vérification finale

- [ ] `npm run typecheck`
- [ ] `npm run lint`
- [ ] `npm run lint:boundaries`
- [ ] `npm run test`
- [ ] `npm run openapi` sans différence non commitée
- [ ] Tous les critères d'acceptation de `spec.md` satisfaits
- [ ] PR ouverte vers `main` (après recette des PDF)
