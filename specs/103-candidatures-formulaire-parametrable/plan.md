# Plan technique — Formulaire de candidature au service paramétrable par église

- **Spec associée** : `./spec.md`
- **Statut** : Validé
- **Mis à jour le** : 2026-12-10

> Ce plan traduit la spec en **approche technique** conforme à `../constitution.md`.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : `src/app/` n'importe `serving` que par `@/modules/serving`,
      `@/modules/serving/auth` et `@/modules/serving/schemas`. Le moteur de formulaires partagé
      sort de `forms` vers `src/lib/form-engine/` (infrastructure pure, comme
      `src/lib/site-engine/`, ADR-0034) : `serving` ne dépend **pas** de `forms`, les deux règles
      dependency-cruiser `no-serving-imports-other-modules` et `no-forms-imports-other-modules`
      restent inchangées.
- [x] **Sécurité** : routes du formulaire derrière `requireServingManage(churchId)` (lecture) et
      une nouvelle garde `requireServingFormEdit(churchId)` (écriture) ; `churchId` obligatoire
      dans chaque corps/requête ; route publique inchangée dans sa garde (église résolue par le
      slug, Turnstile, débit limité, taille bornée).
- [x] **Permissions** via `rolePermissions` (`serving:manage`) ; **aucune permission nouvelle**,
      matrice inchangée. Le rôle de responsable / adjoint du PVS est une donnée (département de
      fonction `VIE_DES_STAR`), comme le reste du module.
- [x] **Validation** Zod sur toutes les mutations : définition du formulaire
      (`servingFormDefinitionSchema`), actions (`servingFormActionSchema`), envoi public
      (`publicApplicationSchema` + réponses validées par le moteur).
- [x] **Migration** Prisma `…_103_candidatures_formulaire_parametrable` (tables + colonnes +
      reprise SQL des candidatures existantes) ; jamais `db push`.
- [x] **Enums** importés depuis `@/generated/prisma/client` (aucun nouvel enum Prisma : les types
      de question restent une liste fermée côté Zod, comme `FormQuestionType` hors base pour le
      JSON).
- [x] **UI** : composants `src/components/ui/` (`Input`, `Textarea`, `FileInput`, `Checkbox`,
      `choiceChipClasses`, `Tabs`, `Alert`, `ConfirmModal`, `PageHeader`, `Switch`) ; l'éditeur
      de question du constructeur de formulaires est **extrait** et partagé plutôt que réécrit.
- [x] **ADR** : nouvel **ADR-0038 — Formulaires versionnés par instantané** (voir « Décisions »),
      qui amende la conséquence « la validation dépend de la version courante » d'ADR-0030.

## Approche générale

Le formulaire de candidature devient une **définition JSON versionnée par église**, écrite dans le
même vocabulaire que les formulaires de la spec 079 (types de question, choix, obligatoire, aide,
condition d'affichage) et validée par **le même moteur** (`parseAnswers`, `visibleQuestionIds`,
`displayValue`), extrait dans `src/lib/form-engine/` pour être partagé sans lier les deux modules.

Fil directeur, en quatre idées :

1. **Instantané immuable par mise en ligne.** Chaque « Mettre en ligne » crée une version figée
   (`serving_form_versions`) ; une candidature pointe la version qu'elle a remplie et porte ses
   réponses en JSON. Fiche, PDF et « Mon profil » se calculent **toujours** à partir de la paire
   (version, réponses) : une modification ultérieure ne peut rien changer à une fiche reçue
   (exigence 1).
2. **Formulaire par défaut figé dans le code.** `DEFAULT_SERVING_FORM` (version « 0 ») reproduit
   exactement le formulaire actuel, sections, libellés de fiche et règles d'affichage compris. Une
   église qui ne touche à rien n'a **aucune ligne** : son formulaire public est la version 0, et
   ses candidatures — anciennes comprises, reprises par la migration — pointent la version 0
   (exigence 2). Un test verrouille l'empreinte de cette constante.
3. **Questions d'identité à rôle.** Six questions portent un rôle (`firstName`, `lastName`,
   `birthDate`, `phone`, `email`, `photo`), non supprimables, à type fixe. À l'envoi, leurs
   valeurs sont **recopiées dans les colonnes existantes** de `serving_applications` : accueil
   (fiche STAR), entretien, emails, liste et purge continuent de lire les mêmes colonnes, sans
   changement.
4. **Une seule mise en forme de la fiche.** Une fonction pure `buildApplicationSheet(version,
   réponses)` produit le modèle « encart d'identité + rubriques + éléments » consommé par la vue
   HTML (PVS, département, « Mon profil ») et par le PDF (filtré par « Afficher dans le PDF »).

Livraison en lots sur la branche `feat/candidatures-formulaire-parametrable` (sous-PR par lot),
une seule PR finale vers `main` après validation en recette de la comparaison des PDF (question
ouverte de la spec : tranchée ainsi).

## Modèle de données

```prisma
/// Formulaire de candidature d'une église (spec 103). Absent = formulaire par défaut (version 0).
model ServingForm {
  id                 String    @id @default(cuid())
  churchId           String    @unique
  /// Brouillon en cours (définition complète), null = aucun brouillon.
  draft              Json?
  /// Incrémenté à chaque enregistrement du brouillon : garde contre deux éditions concurrentes.
  draftRevision      Int       @default(0)
  draftUpdatedAt     DateTime?
  draftUpdatedById   String?
  /// Version en ligne, null = formulaire par défaut (version 0).
  publishedVersionId String?   @unique
  updatedAt          DateTime  @updatedAt

  church           Church               @relation(fields: [churchId], references: [id], onDelete: Cascade)
  publishedVersion ServingFormVersion?  @relation("ServingFormPublished", fields: [publishedVersionId], references: [id])
  draftUpdatedBy   User?                @relation(fields: [draftUpdatedById], references: [id], onDelete: SetNull)

  @@map("serving_forms")
}

/// Version mise en ligne : immuable, sans donnée personnelle (questions seulement).
model ServingFormVersion {
  id            String    @id @default(cuid())
  churchId      String
  /// 1, 2, 3… par église (0 = formulaire par défaut, jamais en base).
  number        Int
  definition    Json
  publishedAt   DateTime  @default(now())
  publishedById String?
  /// Remplacée par une version plus récente : borne la tolérance d'envoi (cas limite « candidat en cours »).
  supersededAt  DateTime?

  church       Church               @relation(fields: [churchId], references: [id], onDelete: Cascade)
  publishedBy  User?                @relation(fields: [publishedById], references: [id], onDelete: SetNull)
  applications ServingApplication[]
  publishedOf  ServingForm?         @relation("ServingFormPublished")

  @@unique([churchId, number])
  @@map("serving_form_versions")
}

model ServingApplication {
  // … colonnes d'identité inchangées et toujours écrites :
  // firstName, lastName, birthDate, phone, email, photoKey, consentAt
  /// Version remplie, null = formulaire par défaut (version 0).
  formVersionId String?
  /// Réponses par clé de question (valeurs du moteur), photo exclue (photoKey).
  answers       Json
  formVersion   ServingFormVersion? @relation(fields: [formVersionId], references: [id], onDelete: Restrict)

  // Colonnes de l'ancienne fiche (profession … specificDetails, pcncTrainings) : rendues
  // nullables / à défaut, plus écrites ni lues ; supprimées à une version ultérieure.
  @@index([formVersionId])
}
```

**Migration** `prisma/migrations/2026121609xxxx_103_candidatures_formulaire_parametrable/` :

1. Crée `serving_forms`, `serving_form_versions` ; ajoute `formVersionId` et `answers` (JSON, défaut
   `'{}'` le temps de la reprise) à `serving_applications`.
2. **Reprise SQL** des candidatures existantes : `UPDATE serving_applications SET answers =
   JSON_OBJECT(…)` avec les **clés stables** de `DEFAULT_SERVING_FORM` (`firstName`, `lastName`,
   `birthDate` → `DATE_FORMAT('%Y-%m-%d')`, `profession`, `maritalStatus` → identifiant de choix
   `SINGLE|MARRIED|…`, `childrenCount`, `address` → objet `{street, postalCode, city, country}`,
   `phone`, `email`, `baptized` → booléen JSON ou absent, `baptismDate`, …, `pcncTrainings` →
   tableau existant). Les valeurs `NULL` sont **omises** de l'objet (même règle que le moteur :
   non renseigné = absent). `formVersionId` reste `NULL` (version 0).
3. Rend nullables les colonnes de l'ancienne fiche non reprises en colonnes d'identité
   (`pcncTrainings` passe à `NULL` autorisé). Elles ne sont plus écrites ; le retour arrière vers
   la version précédente de l'application reste possible pendant une version (les candidatures
   reçues entre-temps s'y afficheraient incomplètes — documenté dans le runbook de release).

Un test de cohérence (`default-form.test.ts`) vérifie que les clés produites par le SQL de reprise
sont exactement celles de `DEFAULT_SERVING_FORM` (lecture du fichier `migration.sql` et
comparaison de la liste des clés), pour que la migration et la constante ne divergent pas.

## Définition du formulaire (schéma pur)

`src/modules/serving/form-schema.ts` (pur, ré-exporté par `@/modules/serving/schemas`) :

```ts
type ServingFormDefinition = {
  sections: Array<{
    key: string;            // stable
    title: string;          // titre sur le formulaire (« Pour mieux te connaître »)
    sheetTitle?: string;    // titre sur la fiche et le PDF (« Pour mieux la connaître »), défaut = title
    intro?: string;         // texte d'introduction facultatif
    questions: ServingQuestion[];
  }>;
  /** Section « Qui verra ta fiche ? » : principe fixe, introduction modifiable. */
  consent: { intro: string };  // gabarit avec {eglise} et {conservation}
};

type ServingQuestion = {
  key: string;                         // stable ; les nouvelles : `q_<aléa>`
  type: EngineQuestionType | "PHOTO";  // PHOTO réservé au rôle photo
  label: string;
  note?: string;                       // mention en clair après le libellé (« églises ICC, facultatif »)
  help?: string;
  required: boolean;
  role?: "firstName" | "lastName" | "birthDate" | "phone" | "email" | "photo";
  config?: { min?, max?, maxLength?, pastOnly?, placeholder?, autoComplete? };
  choices?: Array<{ key: string; label: string }>;
  condition?: { questionKey: string; value: string } | null;
  half?: boolean;                      // demi-largeur sur le formulaire (Prénom | Nom)
  sheet?: {
    label?: string;                    // libellé sur la fiche (« A déjà servi »), défaut = label
    placement?: "identity" | "section";// encart d'identité ou rubrique (défaut : section)
    wide?: boolean;                    // pleine largeur sur la fiche et le PDF
    emptyAs?: "hide" | "notAnswered";  // défaut : notAnswered pour YES_NO et MULTIPLE_CHOICE, hide sinon
    pdf?: boolean;                     // « Afficher dans le PDF », défaut true
  };
};
```

Règles structurelles vérifiées par `validateServingFormDefinition` (pur, au-delà de Zod) : six rôles
présents une fois chacun avec leur type imposé (`SHORT_TEXT`, `SHORT_TEXT`, `DATE`, `PHONE`, `EMAIL`,
`PHOTO`), `firstName`/`lastName`/`birthDate`/`photo` obligatoires ; `PHOTO` seulement pour ce rôle ;
clés uniques ; condition vers une question **antérieure**, à choix ou oui/non, avec une valeur
existante ; pas de `SESSION_LEVEL`, `RATING` ni `CONSENT` (le consentement est la section fixe) ;
bornes : 12 sections, 80 questions, 50 choix. Les libellés de rôle restent libres (spec).

Le moteur gagne, dans `src/lib/form-engine/` et sans effet sur les formulaires existants :
`config.maxLength` (texte, email, téléphone), `config.pastOnly` (date ≤ aujourd'hui) et un type
`ADDRESS` (objet `{street, postalCode, city, country}`, chaque partie facultative, bornée ;
`displayValue` = « rue, CP ville, pays », identique à l'actuel). Le constructeur de la spec 079
continue de masquer `ADDRESS` comme il masque `SESSION_LEVEL`.

`DEFAULT_SERVING_FORM` (`src/modules/serving/services/default-form.ts`) : six sections et ~32
questions recopiant libellés, aides, placeholders, longueurs, conditions (« Date de baptême » si
`baptized = true`…), demi-largeurs et libellés de fiche actuels de `ServingForm.tsx`,
`ApplicationAnswers.tsx` et `pdf.tsx` ; introduction du consentement = texte actuel avec
`{eglise}`/`{conservation}`.

## API

Toutes sous `/api/serving` (préfixe déjà déclaré dans le manifeste `serving`, rien à ajouter à
`routes`), chacune avec son `contract.ts` ; `npm run openapi` et `docs/openapi.json` commités.

| Endpoint | Méthode | Garde | Entrée (Zod) | Sortie |
|---|---|---|---|---|
| `/api/serving/form` | GET | `requireServingManage(churchId)` | query `{ churchId }` | `{ published: { versionId \| null, number, definition, publishedAt }, draft: { definition, revision, updatedAt, updatedBy } \| null, canEdit }` |
| `/api/serving/form` | PUT | `requireServingFormEdit(churchId)` | `{ churchId, definition, baseRevision }` | `{ revision }` — 409 si `baseRevision` périmé ; 400 sur règle structurelle (message nommant la question) |
| `/api/serving/form` | POST | `requireServingFormEdit(churchId)` | `{ churchId, action: "publish" \| "discard", baseRevision }` | `publish` → `{ versionId, number }` ; `discard` → `{ ok }` |
| `/api/serving/public/[churchSlug]` | POST | publique (inchangée : slug, Turnstile, débit, 9 Mo) | multipart : `photo`, `answers` (JSON), `formVersion` (`"0"` ou id), `consent`, `turnstileToken`, `website` | `{ manageToken }` ; **409** `{ code: "FORM_CHANGED", definition, version }` si la version vue n'est plus acceptée |
| `/api/serving/applications/[id]/pdf` | GET | inchangée | — | PDF calculé depuis (version, réponses) |
| `/api/serving/applications/[id]`, `/api/serving/me` | GET | inchangées | — | ajoutent `sheet` (modèle de fiche) à la place des champs de l'ancienne fiche |

Envoi public (`submitApplication`) :
1. Résout la version vue : la version en ligne, ou une version **remplacée depuis moins de
   24 h** (`supersededAt`) ; sinon 409 `FORM_CHANGED` avec la définition en ligne — le client
   remonte le nouveau formulaire en gardant les réponses dont la clé existe encore.
2. `parseAnswers` du moteur sur les questions aplaties de la version (conditions, obligatoires,
   types, bornes) ; erreurs renvoyées par clé de question (`details: [{ field: key, message }]`,
   format déjà lu par le client).
3. Règle de contact : au moins `phone` ou `email` renseigné, sinon 400 « Indique un téléphone ou
   une adresse e-mail pour qu'on puisse te joindre. » (l'obligatoire posé par l'église s'applique
   en plus, par le moteur).
4. Photo : `normalizePhoto` inchangé ; consentement coché obligatoire (inchangé).
5. Écrit `answers` (sans photo), `formVersionId`, et les colonnes d'identité depuis les rôles.

## Services / logique métier

Dans `src/modules/serving/services/` (ré-exportés par l'index) :

- `form.ts` : `getServingForm(churchId)` (version en ligne + brouillon), `saveServingFormDraft`,
  `publishServingForm` (transaction : verrou sur `serving_forms`, revérifie `draftRevision`,
  crée la version `number + 1`, pose `supersededAt` sur l'ancienne, vide le brouillon),
  `discardServingFormDraft`, `loadPublishedDefinition(churchId)`, `loadVersion(id | null)` (null ⇒
  `DEFAULT_SERVING_FORM`). Chaque geste écrit `logAudit` (`entityType: "ServingForm"`,
  action `UPDATE_DRAFT` / `PUBLISH` / `DISCARD_DRAFT`, détails : numéro de version, nombre de
  questions — jamais de réponse).
- `default-form.ts` : `DEFAULT_SERVING_FORM` (constante figée) + `DEFAULT_SERVING_FORM_HASH`.
- `form-rules.ts` (pur) : `validateServingFormDefinition`, `flattenQuestions(definition)` →
  `EngineQuestion[]` (positions, choix par clé), `identityFromAnswers(definition, values)`,
  `contactRule(values)`, `mergeAnswersOnChange(oldDef, newDef, answers)` (réponses conservées
  côté client après un 409).
- `sheet.ts` (pur) : `buildApplicationSheet(definition, answers, { audience: "app" | "pdf" })` →
  `{ name, identityItems, sections: [{ title, items: [{ label, value, wide }] }] }`. Applique :
  questions non posées (condition fausse, via `visibleQuestionIds`) masquées ; vide ⇒ `emptyAs` ;
  `pdf: false` exclu en audience `pdf` ; libellé et titre de fiche ; rubrique vide masquée ;
  rôles `firstName`/`lastName` → nom de l'encart, `photo` exclue.
- `pdf.tsx` : `renderApplicationPdf(sheet, photo, church)` — même mise en page (en-tête, encart,
  rubriques, pied), désormais pilotée par le modèle de fiche au lieu des champs codés en dur.
- `applications.ts`, `own.ts` : lisent `answers` + version et exposent `sheet` ; `submitApplication`
  reçoit `(churchId, pvsDeptIds, { versionId, values, identity }, photo)`.
- `access.ts` (pur) : `canEditServingForm(user, churchId, pvsDeptIds, rolePermissions)` = Super
  Admin, `serving:manage`, ou rôle `DEPARTMENT_HEAD` dont les départements comptent un département
  PVS (principal ou adjoint, `user_departments`) — même lecture que `getPortalAccess`. Le Ministre
  du ministère et les simples membres restent en lecture (`canManageApplications`).
- `auth.ts` : `ServingActor.canEditForm` + `requireServingFormEdit(churchId)`.

Purge (`lifecycle.ts`) : inchangée — la ligne de candidature porte réponses et photo ; une version
ne contient aucune donnée personnelle et n'est jamais purgée (`onDelete: Restrict` côté
candidature empêche de la supprimer tant qu'elle sert). Les tâches cron de `forms` (purge,
signaux) ne voient pas les candidatures : stockage distinct.

## UI / composants

- **Extraction partagée** (lot 2, sans changement de comportement pour la spec 079) :
  `QuestionCard` et `ConditionEditor` sortent de `evenements/formulaires/[id]/FormEditor.tsx` vers
  `src/components/forms/QuestionEditor.tsx`, avec une prop `extras` (rendu additionnel) et
  `locked` (type et suppression verrouillés, obligatoire verrouillé). `FormEditor` les réutilise.
- **Constructeur** `/personnes/candidatures/formulaire` (nouvelle entrée `paths.servingForm()`,
  lien « Formulaire de candidature » dans l'en-tête de `/personnes/candidatures` pour
  `canManage`) : page serveur (garde `requireServingManage`) + client `ServingFormBuilder` :
  - onglets `Tabs` (mode état) **Construction** / **Aperçu** ;
  - sections repliables (titre, titre sur la fiche, introduction ; ajouter, renommer,
    réordonner, supprimer une section vide ou déplacer ses questions) ; questions via
    `QuestionEditor` + extras serving : « Afficher dans le PDF » (`Switch`), « Libellé sur la
    fiche », « Demi-largeur », pastille « Requise par les candidatures » et verrouillages des
    rôles, règle « au moins un téléphone ou un email » rappelée sous Téléphone/Email ;
  - consentement : seule l'introduction est éditable, aperçu des variables ;
  - bandeau d'état (`Alert`) : « En ligne : version N du JJ/MM » / « Brouillon non mis en ligne
    (modifié le … par …) » avec **Mettre en ligne** et **Abandonner le brouillon**
    (`ConfirmModal`) ; enregistrement explicite du brouillon, 409 ⇒ message « modifié
    entre-temps, recharge » ; garde de sortie si non enregistré (même motif que `/finances/dons`) ;
  - lecture seule (`canEdit = false`) : mêmes écrans sans contrôles d'édition.
- **Formulaire public** `src/app/servir/[churchSlug]/ServingForm.tsx` réécrit en **rendu piloté
  par la définition** : `Card` par section, widgets actuels par type (`Pills` pour oui/non et
  choix unique, pastilles à cocher pour choix multiple, `Input`/`Textarea`, `FileInput` + aperçu
  canvas pour la photo, `ADDRESS` = disposition actuelle Rue / Ville | CP / Pays), paires
  `half`, conditions par `visibleQuestionIds`, consentement, piège, Turnstile, écran de succès et
  `InterviewManager` inchangés. Envoi : `answers` JSON + `formVersion`. Sur 409, remplace la
  définition et conserve les réponses (`mergeAnswersOnChange`), avec un `Alert` « Le formulaire
  vient d'être mis à jour : vérifie les nouvelles questions ». Le même composant sert l'**aperçu**
  du constructeur (prop `preview` : envoi désactivé, pas de Turnstile).
- **Fiche** : `ApplicationAnswers.tsx` rend le `sheet` (encart identité + photo, rubriques) ;
  utilisé tel quel par la fiche PVS/département et `/profile/candidature`.
- Guide (`GuideContent`, catégorie candidatures) et fiche de l'assistant (`knowledge/`) : nouvelle
  entrée « Adapter le formulaire de candidature », audience PVS/Admin.
- `CLAUDE.md` (spécificités du module candidatures), `docs/database.md`, ADR-0038.

## Découpage en lots (sous-PR vers `feat/candidatures-formulaire-parametrable`)

1. **Moteur partagé** : déplacement `forms/services/engine.ts` + helpers de condition vers
   `src/lib/form-engine/` (forms ré-exporte, aucune modification de comportement), ajouts
   `maxLength`, `pastOnly`, `ADDRESS`.
2. ~~**Éditeur de question partagé**~~ : abandonné (voir « Décisions »).
3. **Données et lecture** : migration + reprise, `DEFAULT_SERVING_FORM`, `form-rules.ts`,
   `sheet.ts`, PDF et fiches pilotés par le modèle — à l'issue du lot, **rien ne change à
   l'écran** pour toutes les églises (tests de parité).
4. **Envoi public** sur la définition (formulaire rendu, route, 409, règle de contact).
5. **Constructeur** : routes `/api/serving/form`, garde d'édition, écran, aperçu, audit.
6. **Documentation et recette** : guide, assistant, CLAUDE.md, runbook de comparaison des PDF.

## Décisions & alternatives écartées

- **Choix : définition JSON versionnée propre à `serving`, moteur partagé dans `src/lib/`
  (validé le 2026-12-10 : candidatures hors des tables des formulaires).** —
  *Pourquoi* : l'exigence « une fiche reçue ne change plus » impose des versions immuables ; le
  stockage relationnel de la spec 079 (`FormQuestion`, `FormAnswer` en cascade sur la question,
  `assertSafeEdit`) borne justement les modifications au lieu de les versionner. Un stockage
  distinct satisfait aussi d'office les exclusions de la spec (absent de la liste des formulaires,
  ni dupliqué ni supprimé, conservation propre, Secrétaire exclu).
- **Écarté : une ligne `Form` de type « candidature » dans le module `forms`.** — *Raison* :
  filtrer ce type dans liste, duplication, suppression, purge, tâches, exports, MCP et permissions
  (`forms:manage` est accordé au Secrétaire) ; ajouter le versionnement à tous les formulaires
  sortirait du périmètre ; et `serving` dépendrait de `forms` (module désactivable : désactiver
  les formulaires couperait les candidatures).
- **Écarté : `serving` importe `@/modules/forms`.** — *Raison* : même dépendance d'activation ;
  le moteur est pur et se partage comme `site-engine` (ADR-0034).
- **Choix : formulaire par défaut dans le code (version 0), pas de ligne par église à la mise en
  service.** — *Pourquoi* : aucune donnée de formulaire dupliquée dans N églises, aucune
  divergence possible entre une copie SQL et le code ; « rien ne change » vaut par
  construction. Le figeage est garanti par un test d'empreinte.
- **Choix : reprise SQL des anciennes candidatures vers `answers`.** — *Pourquoi* : un seul
  chemin de rendu (version, réponses) ; pas d'adaptateur « ancienne fiche » à maintenir.
  *Écarté* : rendu double (colonnes pour les anciennes, JSON pour les nouvelles).
- **Choix : colonnes d'identité conservées et alimentées depuis les rôles.** — *Pourquoi* :
  accueil, entretiens, emails, listes, recherche de doublons et purge restent intacts.
- **Choix : tolérance de 24 h pour une version remplacée, puis 409 avec reprise des réponses
  (validé le 2026-12-10).** —
  *Pourquoi* : traduit littéralement le cas limite (« accepté s'il répond à ce qu'il a vu ; à
  défaut… ») sans laisser indéfiniment ouvertes d'anciennes versions.
- **Écarté en cours d'implémentation : extraction de l'éditeur de question de la spec 079 (lot 2).**
  — *Raison* : `QuestionCard` de `FormEditor.tsx` est lié aux places, à la participation, aux
  sessions et au contact ajouté d'office ; le rendre générique aurait fait courir un risque de
  régression au constructeur 079 pour peu de code partagé. Le constructeur de candidature a sa
  propre carte de question, bâtie sur les mêmes composants `src/components/ui/` ; seul le moteur
  (validation, conditions) est partagé.
- **Choix : brouillon unique avec révision optimiste.** — *Écarté* : historique de brouillons ou
  verrou d'édition ; une église a peu d'éditeurs, un 409 explicite suffit.
- **Choix : libellé et titre « sur la fiche » distincts du formulaire.** — *Pourquoi* : la fiche
  actuelle parle du candidat à la 3e personne (« A déjà servi », « Pour mieux la connaître ») ;
  sans ce champ, la parité de contenu exigée serait impossible.
- **Choix : téléphone en type `PHONE` (format contrôlé) pour les nouveaux envois.** — *Risque
  accepté* : l'actuel accepte du texte libre de 30 caractères ; le moteur exige 6 chiffres et
  `[+0-9 ().-]`. Les anciennes valeurs ne sont jamais revalidées. **Validé le 2026-12-10.**
- **ADR-0038 « Formulaires versionnés par instantané »** à rédiger : versions immuables, réponse
  liée à sa version, formulaire par défaut dans le code, moteur pur dans `src/lib/form-engine/`
  partageable sans dépendance de module. Amende la conséquence d'ADR-0030 sur la validation par
  la version courante (qui reste vraie pour les formulaires de la spec 079).

## Risques & points d'attention

- **Parité de la version 0** (risque principal) : libellés, ordre, conditions, « Non renseigné »
  pour oui/non et formations, masquage des vides, demi-largeurs, mentions. Ordre de l'encart
  d'identité : voir « Écart accepté » ci-dessous.

  **Écart accepté — ordre de l'encart d'identité.** Le modèle unique suit l'ordre du formulaire
  (naissance, profession, statut familial, enfants). L'écran est inchangé ; seul le PDF bouge,
  et uniquement quand la profession est renseignée :

  | Encart (grille 2 colonnes) | Écran avant / après | PDF avant | PDF après |
  |---|---|---|---|
  | Ligne 1 | Date de naissance · Profession | **Profession · Date de naissance** | Date de naissance · Profession |
  | Ligne 2 | Statut familial · Enfants | Statut familial · Enfants | Statut familial · Enfants |

  Sans profession, rien ne change (Date de naissance · Statut familial / Enfants). Contenu
  identique ; signalé dans la comparaison de recette.
- **Reprise SQL** : conversions de types (booléens, dates, `pcncTrainings` JSON, statut
  familial), valeurs vides vs `NULL` ; contrôlée par le job CI `migrations` et un test de clés.
- **Retour arrière** : l'ancienne version de l'application lirait des colonnes vides pour les
  candidatures reçues après la bascule — colonnes conservées une version, runbook.
- **Extraction de l'éditeur de question** : régression possible du constructeur 079 — lot dédié,
  tests existants + e2e du constructeur.
- **Taille du corps public** : `answers` en JSON reste négligeable devant la photo (9 Mo inchangé),
  mais `answers` est borné (64 Ko) avant `JSON.parse`.
- **Questions d'identité renommées** : la recherche de fiche STAR et les emails s'appuient sur les
  rôles, jamais sur les libellés.
- **Sécurité** : le Secrétaire n'a ni `serving:manage` ni rôle PVS ⇒ 403 sur `/api/serving/form`
  (test explicite) ; le brouillon n'est jamais servi au public (seule la version en ligne l'est).

## Stratégie de tests

Vitest, sur le modèle des tests existants (`serving/services/__tests__`, Prisma simulé) :

- **Moteur** (`src/lib/form-engine/__tests__`) : tests actuels de `forms` déplacés et verts sans
  changement ; `maxLength`, `pastOnly`, `ADDRESS` (validation et `displayValue`).
- **Version 0** : empreinte figée de `DEFAULT_SERVING_FORM` ; `validateServingFormDefinition` la
  valide ; clés du SQL de reprise = clés de la constante.
- **Parité fiche/PDF** : fixtures reprenant des candidatures complètes, partielles, sans baptême,
  sans église précédente, sans formations ; on compare `buildApplicationSheet(V0, réponses
  reprises)` à une **copie figée de l'ancien calcul** (items par rubrique de `pdf.tsx` et
  `ApplicationAnswers.tsx` avant changement, conservée en fixture de test) — même libellés,
  valeurs, rubriques ; `pdf.test.ts` étendu (rendu sans erreur, rubrique décochée absente).
- **Règles de définition** : rôles manquants, type changé, obligatoire retiré, condition vers une
  question postérieure, clés dupliquées, types interdits ⇒ erreurs nommées.
- **Envoi** : version en ligne ; version remplacée < 24 h acceptée et liée à cette version ;
  > 24 h ⇒ 409 avec définition ; ni téléphone ni email ⇒ 400 ; colonnes d'identité alimentées
  depuis des rôles renommés ; question masquée non enregistrée ; `mergeAnswersOnChange`.
- **Cycle du brouillon** : enregistrer (révision), conflit 409, publier (numéro, `supersededAt`,
  brouillon vidé, audit), abandonner ; isolement entre églises.
- **Accès** (`access.test.ts`) : `canEditServingForm` vrai pour Super Admin, Admin, responsable et
  adjoint PVS ; faux pour membre STAR du PVS, Ministre du PVS, Secrétaire, responsable d'un autre
  département ; routes `/api/serving/form` : 403 Secrétaire, 403 écriture membre PVS, 200 lecture.
- **Contrats** : `openapi.test.ts` (après `npm run openapi`), `routes-exhaustivite.test.ts`,
  `no-screen-literals.test.ts` (nouvelle adresse via `paths`).
- **E2E** (harnais `e2e/`) : formulaire public d'une église sans modification (mobile et
  ordinateur, axe) ; constructeur : retirer une question, publier, envoyer une candidature, relire
  une candidature antérieure.
- **Recette** : comparaison côte à côte des PDF sur des candidatures réelles (critère
  d'acceptation), avant la PR finale vers `main`.
