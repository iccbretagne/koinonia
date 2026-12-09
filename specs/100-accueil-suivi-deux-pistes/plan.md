# Plan technique — Accueil et suivi des nouveaux arrivants et des nouveaux convertis

- **Spec associée** : `./spec.md`
- **Statut** : Validé
- **Mis à jour le** : 2026-12-08

> Ce plan traduit la spec en **approche technique** conforme à `../constitution.md`.

## Vérification de conformité (constitution)

- [x] **Frontières modules** : `src/app/` n'importe `integration` et `care` que par leur index ;
      `integration` et `care` ne s'importent toujours pas l'un l'autre (la fiche orchestre les deux
      depuis `src/app`, comme le dossier d'accueil le fait déjà).
- [x] **Sécurité** : toute route protégée ; l'église qui fait foi est celle de l'objet (demande,
      suivi, événement) ; routes publiques du formulaire limitées en débit, sans aucune donnée
      renvoyée.
- [x] **Permissions** via `rolePermissions` : aucune permission nouvelle ; les équipes restent des
      **données** (fonctions de département `INTEGRATION`, `MSDP`, nouvelle `FORMATION`), comme
      aujourd'hui.
- [x] **Validation** Zod sur toutes les mutations (schémas dans les `contract.ts` voisins).
- [x] **Migration** Prisma (`prisma migrate dev`), aucune `db push`.
- [x] **Enums** depuis `@/generated/prisma/client`.
- [x] **UI** : `Tabs`, `SegmentedControl`, `Button`, `Field`, `StatusChip`, `Alert`, `EmptyState`,
      `Switch`/`Checkbox`, `BottomSheet` réutilisés ; tokens sémantiques uniquement.

## Approche générale

On **fait évoluer l'existant** plutôt que de créer un nouvel objet « personne » :

- **La fiche = le dossier d'accueil** (`FamilyIntegrationRequest`, page
  `/personnes/integration/dossiers/[id]`). Il porte déjà l'identité, les coordonnées, le
  consentement, la piste Intégration, le suivi MSDP lié (`MsdpFollowUp.requestId`) et le parcours
  (`PersonJourney.sourceRequestId`). On y ajoute un indicateur **`integrationTrack`** : un nouveau
  converti déjà connu (saisie rapide MSDP, ou formulaire « pas la première fois » + appel au salut)
  a un dossier **sans piste Intégration** — il n'entre ni dans la file, ni dans les relances, ni
  dans les statistiques d'intégration.
- **Piste Intégration** = la machine à états existante (`family-state.ts`), plus une étape
  « familles comprises » (horodatage, sans nouveau statut : aucune donnée existante bloquée).
- **Piste MSDP** = `MsdpFollowUp` (module `care`), statuts inchangés.
- **Parcours** = `PersonJourney`, enrichi des formations datées et de la case « Assidu ».
- La page du suivi MSDP (`/pastoral/suivi/convertis/[id]`) **redirige** vers la fiche quand le
  suivi a un dossier ; les liens déjà envoyés par notification restent donc valables sans toucher
  au code des notifications. Un suivi né d'un rendez-vous orienté (sans dossier) garde sa page,
  enrichie au lot 0.

## Modèle de données

```prisma
model FamilyIntegrationRequest {
  // …
  integrationTrack    Boolean   @default(true)   // piste Intégration ouverte
  firstVisit          Boolean?                    // null = historique
  intentionOther      String?   @db.VarChar(300)  // texte libre du souhait « Autre chose »
  familiesExplainedAt DateTime?                   // étape « familles comprises » (berger)
  eventId             String?                     // déjà présent : rempli à l'envoi (événement du jour à CR attendu)
}

enum IntegrationContactIntention { DISCOVER ACCOMPANY JOIN_FAMILY OTHER }

model MsdpFollowUp {
  // …
  sharedWithBergerAt   DateTime?   // le référent ouvre étapes et formations au berger
  sharedWithBergerById String?
}

model PersonJourney {
  // followsPcnc / pcncStartedAt supprimés (jamais renseignés en production)
  pcnc001At   DateTime?   // PCNC 001 « Bienvenue dans le royaume »
  pcnc101At   DateTime?
  pcnc201At   DateTime?
  rttAt       DateTime?
  assiduous   Boolean   @default(false)
  assiduousAt DateTime?
}

/// Formulaire public en cours (spec 100) : état « non envoyé », jamais l'appel au salut.
model IntegrationFormDraft {
  id          String    @id @default(cuid())
  churchId    String
  secretHash  String    @db.Char(64)   // SHA-256 du secret détenu par le navigateur
  step        Int       @default(1)    // dernière étape franchie (1..5)
  answers     Json?                    // réponses saisies (sans appel au salut), effacées à l'envoi / au nettoyage
  eventId     String?                  // événement du jour à CR attendu, s'il y en a un
  submittedAt DateTime?
  anonymizedAt DateTime?
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
  @@index([churchId, createdAt])
  @@map("integration_form_drafts")
}
```

Migration `20261208090000_100_accueil_suivi_deux_pistes` : colonnes ci-dessus, valeur d'énum
`OTHER`, suppression de `followsPcnc`/`pcncStartedAt`, table des brouillons. Fonction de
département `FORMATION` : constante `DEPT_FN.FORMATION` (aucun schéma, `Department.function` est
une chaîne).

## API

| Endpoint | Méthode | Accès | Entrée | Sortie |
|---|---|---|---|---|
| `/api/integration/drafts` | POST | public (5/min/IP) | `{ churchId }` | `{ id, secret }` |
| `/api/integration/drafts/[id]` | PATCH | public, secret en en-tête | `{ step, answers }` (Zod, sans appel au salut) | `{ ok }` |
| `/api/integration/requests` | POST | public (existant) | + `firstVisit`, `intention` (`OTHER`), `intentionOther`, `draftId`/`draftSecret` ; `email` facultatif conservé pour les anciens onglets | inchangée |
| `/api/integration/requests/[id]` | PATCH | existant | + action `explain` | existant |
| `/api/integration/welcome` | GET | équipes Intégration/MSDP, `integration:manage` | `?eventId` | événements du jour à CR attendu, comptage, formulaires du jour (non envoyés anonymes) |
| `/api/integration/welcome/count` | PUT | équipe Intégration, `integration:manage` | `{ eventId, key, value }` | section Intégration du CR |
| `/api/integration/convertis` | POST | équipe MSDP, `care:qualify`, `integration:manage` | identité, téléphone, quartier, tranche d'âge, accord, `existingRequestId?` | `{ requestId }` |
| `/api/integration/convertis/search` | GET | idem | `?q` | dossiers correspondants (nom, téléphone) |
| `/api/integration/parcours/[id]/training` | PATCH | pôle formation, équipe MSDP, référent en charge, `integration:manage` | `{ pcnc001?, pcnc101?, pcnc201?, rtt?, assiduous? }` | parcours |
| `/api/care/followups/[id]/share` | PUT/DELETE | accompagnant en charge, `care:qualify`, équipe MSDP | — | suivi |

Chaque route a son `contract.ts` ; `npm run openapi` régénère `docs/openapi.json`. Les routes
publiques sont déclarées dans `routes.public` du manifeste `integration` (`method` précisé).

## Services / logique métier

- `integration/services/drafts.ts` : `createDraft`, `updateDraft` (vérifie l'empreinte du secret,
  ne descend jamais d'étape, refuse un brouillon envoyé), `submitDraft` (dans la transaction de
  l'envoi : `submittedAt`, réponses effacées), `purgeDrafts(now)` (7 jours : réponses effacées,
  `anonymizedAt` posé ; la ligne reste pour les statistiques), `draftFunnel(churchId, from, to)`.
- `integration/services/welcome.ts` : `welcomeEvents(churchId, now)` (événements du jour, heure de
  Paris, `reportEnabled`), `setIntegrationCount(...)` (upsert du compte rendu et de **la seule
  section Intégration**, clé par clé, en transaction : deux téléphones ne s'écrasent pas),
  `todayForms(churchId, eventId)`.
- `integration/services/family-state.ts` : action `explain` (depuis `CONTACTED`, berger ou équipe),
  effacée par les retours en arrière.
- `integration/services/tracks.ts` (pur) : `openTracks({ firstVisit, salvationCall })` →
  `integrationTrack` (faux seulement si « pas la première fois » **et** appel au salut).
- `care/services/followups.ts` : `shareWithBerger`/`unshareWithBerger` ; correction de
  `startMsdpFollowUpFromIntegrationRequest` (rattache le parcours).
- `src/app/(auth)/personnes/integration/dossiers/[id]/_access.ts` : **droits de la fiche**, calculés
  une fois côté serveur : `integration` (`full` | `berger` | `none`), `msdp` (`detail` | `steps` |
  `status` | `referent` | `none`), `contacts`, `training`. Règles de la spec : le référent MSDP voit
  l'intégration (repliée), l'équipe Intégration voit l'état MSDP sans détail, le berger voit le
  nom du référent (ou étapes et formations si ouvert).
- Tâche cron `integration-drafts` (quotidienne) : `purgeDrafts`.

## UI / composants

- **Fiche** (`dossiers/[id]`) : en-tête commun (nom, pastilles nouvel arrivant / nouveau converti,
  quartier, âge, **Appeler** / **WhatsApp**) ; sur ordinateur, deux colonnes (pistes) puis le
  parcours ; sur téléphone, onglets `Tabs` (piste du lecteur d'abord) et prochaine étape en barre
  basse (`data-k-bottom-bar`). Le composant existant `RequestDetail` est découpé : la piste
  Intégration et ses actions sont reprises telles quelles, la section MSDP est remplacée par un
  panneau à visibilité calculée, le parcours par une carte « Formations et assiduité ».
- **Accueil du dimanche** (`/personnes/integration/accueil`) : sélecteur d'événement si plusieurs,
  cinq compteurs (saisie libre + boutons), liens rapides (QR du formulaire, saisie rapide MSDP),
  « Formulaires du jour » rafraîchis toutes les 15 s, contrôle « comptés / formulaires ».
- **Nouveaux arrivants** : la liste des dossiers (`dossiers/`), filtrée `integrationTrack`.
- **Nouveaux convertis** (`/personnes/integration/convertis`) : file MSDP (tous pour l'équipe,
  les siens pour un référent hors équipe), lignes vers la fiche ; bouton « Nouveau converti ».
- **Saisie rapide MSDP** (`/personnes/integration/convertis/nouveau`) : recherche de dossiers
  existants puis rattachement ou création.
- **Supervision** (`/personnes/integration/supervision`) : une ligne par personne, piste
  Intégration (étape, berger, retard) et piste MSDP en information seule ; filtres.
- **Formulaire public** (`/rejoindre/[slug]`) : réécrit en 5 étapes horizontales (fil
  d'avancement, récapitulatif, consentement en une ligne + « En savoir plus »), enregistrement à
  chaque étape, sans email.
- **Navigation** : bloc « Intégration » (nouvelles entrées), « Portail des nouveaux »,
  Pastoral › « Soins pastoraux » (le suivi des convertis en sort), raccourcis d'équipe sur l'Accueil.
- **Statistiques intégration** : section « Où le formulaire s'arrête » (brouillons par étape).

## Décisions & alternatives écartées

- **Choix** : la fiche est le dossier d'accueil, avec `integrationTrack`. — *Pourquoi* : toutes les
  personnes reçues ont déjà un dossier ; aucune reprise de données, aucune nouvelle page à droits.
- **Écarté** : un nouveau modèle « Personne » ou une fiche ancrée sur `PersonJourney`. — *Raison* :
  migration de toutes les données, double source d'identité, réécriture de l'écran existant.
- **Choix** : « familles comprises » est un horodatage, pas un statut. — *Pourquoi* : les dossiers
  déjà « contactés » ne sont pas bloqués ; les relances et statistiques par statut restent justes.
- **Choix** : le comptage écrit dans le compte rendu existant (section Intégration). — *Pourquoi* :
  la spec veut la même donnée des deux côtés ; aucune copie à synchroniser.
- **Choix** : brouillon détenu par un secret de navigateur (empreinte seule en base). — *Pourquoi* :
  un identifiant seul permettrait à n'importe qui d'écrire dans le brouillon d'un autre.
- **Écarté** : conserver l'appel au salut dans le brouillon. — *Raison* : donnée religieuse sans
  consentement (RGPD art. 9) ; elle n'existe qu'à l'envoi.
- **Choix** : une seule PR de feature (lots en commits distincts), plus la PR du lot 0 vers `main`.
  — *Pourquoi* : les lots partagent le schéma et la fiche ; la recette se fait sur la branche.

## Risques & points d'attention

- **Découpage de `RequestDetail`** (1 800 lignes) : risque de régression sur les actions
  d'intégration → les extraire sans les réécrire, tests de droits sur `_access.ts`.
- **Compte rendu édité en parallèle** : la page de saisie du CR réécrit toutes ses sections ; la
  dernière écriture fait foi (accepté par la spec).
- **Anciens onglets du formulaire** : l'API continue d'accepter l'ancien corps (email, sans brouillon).
- **Droits** : l'équipe Intégration perd la vue détaillée du suivi MSDP qu'elle avait dans le
  dossier — voulu par la spec, à signaler en recette.

## Stratégie de tests

- Unitaires purs : `openTracks`, droits de la fiche (`_access.ts`, toutes les combinaisons de la
  spec), transitions `explain`, `draftFunnel`, sélection de l'événement du jour (heure de Paris).
- Services (Prisma simulé) : brouillons (secret, étape monotone, effacement de l'appel au salut,
  purge à 7 jours), comptage (fusion clé par clé), saisie rapide (rattachement sans doublon).
- Routes : contrats Zod, 404 hors église, refus sans droit, débit public.
- `routes-exhaustivite`, `openapi`, `no-screen-literals`, matrice de permissions (inchangée).
- E2E existant (`e2e/`) relancé par la CI ; recette manuelle sur téléphone.
