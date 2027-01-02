# Base de données

MariaDB 10.11 via Docker. ORM Prisma avec connecteur MySQL.
Tous les IDs sont des `String @default(cuid())`.

## Schéma relationnel

```
┌──────────────────────────────────────────────────────────────────────┐
│                          NextAuth                                    │
│  accounts ←── users ──→ sessions                                     │
│                 │        verification_tokens                         │
└─────────────────┼────────────────────────────────────────────────────┘
                  │
                  │ churchRoles
                  ▼
┌──────────────────────────────────────────────────────────────────────┐
│                         Domaine                                      │
│                                                                      │
│  churches ◄─── user_church_roles ───► users                         │
│     │               │                                                │
│     │               │ departments                                    │
│     │               ▼                                                │
│     │          user_departments ───► departments                     │
│     │                                    │                           │
│     ├──► ministries ──► departments ◄────┘                          │
│     │                       │                                        │
│     │                       ├──► members ──► plannings               │
│     │                       │        │           ▲                   │
│     │                       │        ├──► member_user_links          │
│     │                       │        ├──► member_link_requests       │
│     │                       │        ├──► discipleships              │
│     │                       │        └──► discipleship_attendances   │
│     │                       ├──► tasks ──► task_assignments          │
│     │                       └──► event_report_sections               │
│     │                                    ▲                           │
│     ├──► events ──► event_departments ───► plannings                │
│     │        │           │                                           │
│     │        │           └──► task_assignments                       │
│     │        ├──► announcement_events ◄── announcements             │
│     │        ├──► discipleship_attendances                          │
│     │        └──► event_reports ──► event_report_sections           │
│     │                                          │                     │
│     ├──► announcements ──► requests ───────────┘                    │
│     ├──► requests                                                    │
│     ├──► member_user_links                                           │
│     ├──► member_link_requests                                        │
│     ├──► discipleships                                               │
│     └──► event_reports                                               │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘

┌──────────────────────────────────────────────────────────────────────┐
│                         Module Média                                 │
│                                                                      │
│  churches ──► media_events ──► media_photos                         │
│          │         │                                                 │
│          │         └──► media_share_tokens                          │
│          │                                                           │
│          ├──► media_projects ──► media_files ──► media_file_versions│
│          │              │             │                              │
│          │              │             ├──► media_comments           │
│          │              └──► media_share_tokens                     │
│          │                                                           │
│          ├──► media_zip_jobs                                         │
│          └──► media_settings                                         │
│                                                                      │
└──────────────────────────────────────────────────────────────────────┘
```

## Modèles

### NextAuth (gestion automatique)

| Table | Description |
|---|---|
| `accounts` | Comptes OAuth liés à un utilisateur (Google) |
| `sessions` | Sessions actives |
| `verification_tokens` | Tokens de vérification email |

### Domaine

#### `churches`

Tenant principal. Chaque église est un espace isolé.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `name` | String | Nom de l'église |
| `slug` | String (unique) | Identifiant URL |
| `createdAt` | DateTime | Date de création |
| `updatedAt` | DateTime | Dernière modification |

> `slug` sert aussi d'**identifiant public de partage** pour le module audio (spec 036) : une
> église le communique hors application à une autre pour que celle-ci ouvre sa bibliothèque
> publiée (`audio_library_shares`, voir Module Audio). Deux relations inverses portent ce
> partage sur `churches` : `audioSharesGranted` (partages accordés, côté propriétaire) et
> `audioSharesReceived` (partages reçus, côté invitée).

#### `users`

Utilisateurs de l'application. Créés automatiquement à la première connexion Google via NextAuth.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `email` | String (unique) | Adresse email |
| `name` | String? | Nom affiché (fourni par Google) |
| `displayName` | String? | Nom d'affichage personnalisé (défini par l'utilisateur) |
| `image` | String? | URL avatar Google |
| `emailVerified` | DateTime? | Date de vérification (NextAuth) |
| `isSuperAdmin` | Boolean | Super administrateur global (default: false) |
| `hasSeenTour` | Boolean | Indique si l'utilisateur a vu la visite guidée (default: false) |
| `createdAt` | DateTime | Date de création |
| `updatedAt` | DateTime | Dernière modification |

#### `user_church_roles`

Association utilisateur-église-rôle. Un utilisateur peut avoir plusieurs rôles dans plusieurs églises.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `userId` | String | Ref vers `users` |
| `churchId` | String | Ref vers `churches` |
| `role` | Role (enum) | `SUPER_ADMIN`, `ADMIN`, `SECRETARY`, `MINISTER`, `DEPARTMENT_HEAD`, `DISCIPLE_MAKER`, `REPORTER`, `STAR` |
| `ministryId` | String? | Ref vers `ministries` (pour MINISTER) |

Contrainte unique : `[userId, churchId, role]`

#### `user_departments`

Départements assignés à un rôle utilisateur-église.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `userChurchRoleId` | String | Ref vers `user_church_roles` |
| `departmentId` | String | Ref vers `departments` |
| `isDeputy` | Boolean | `true` = responsable adjoint, `false` = responsable principal (default: false) |

Contrainte unique : `[userChurchRoleId, departmentId]`

#### `ministries`

Ministères d'une église (Accueil, Louange, Communication...).

| Champ | Type | Description |
|---|---|---|
| `name` | String | Nom du ministère |
| `churchId` | String | Ref vers `churches` |

#### `departments`

Départements d'un ministère (Choristes, Musiciens, Son...).

| Champ | Type | Description |
|---|---|---|
| `name` | String | Nom du département |
| `ministryId` | String | Ref vers `ministries` |
| `function` | String? | Fonction spéciale : `SECRETARIAT`, `COMMUNICATION`, `PRODUCTION_MEDIA`, ou valeur personnalisée (nullable) |
| `contactEmail` | String? | Adresse d'équipe du département (spec 077) : pour un département `VIE_DES_STAR`, reçoit une copie des nouvelles candidatures et des renvois (lien seul) |

#### `members`

Membres d'un département (les personnes planifiées). Appelés **STAR** (Serviteur Travaillant Activement pour le Royaume).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `firstName` | String | Prénom |
| `lastName` | String | Nom |
| `email` | String? | Adresse email (optionnel) |
| `phone` | String? | Numéro de téléphone (optionnel) |
| `createdAt` | DateTime | Date de création |

Départements d'appartenance : `member_departments` (un ou plusieurs, dont un principal).

#### `member_user_links`

Liaison entre un membre (STAR) et un compte utilisateur. Permet au membre de se connecter et d'accéder à son planning personnel.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `memberId` | String (unique) | Ref vers `members` (un membre ne peut avoir qu'un seul lien, cascade delete) |
| `userId` | String | Ref vers `users` |
| `churchId` | String | Ref vers `churches` |
| `validatedAt` | DateTime? | Date de validation de la liaison (null = en attente) |
| `validatedById` | String? | Ref vers `users` (administrateur validateur) |

Contraintes : `memberId` unique ; `[userId, churchId]` unique (un utilisateur ne peut être lié qu'à un seul membre par église).

#### `member_link_requests`

Demandes de liaison entre un compte utilisateur et un profil membre. Soumises par l'utilisateur, validées par un administrateur.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `userId` | String | Ref vers `users` (demandeur) |
| `memberId` | String? | Ref vers `members` (membre sélectionné, nullable si inconnu) |
| `firstName` | String? | Prénom saisi manuellement (si memberId absent) |
| `lastName` | String? | Nom saisi manuellement (si memberId absent) |
| `phone` | String? | Téléphone saisi manuellement (si memberId absent) |
| `churchId` | String | Ref vers `churches` |
| `status` | MemberLinkRequestStatus | `PENDING`, `APPROVED`, `REJECTED` (default: `PENDING`) |
| `rejectReason` | String? | Motif de rejet (renseigné si `REJECTED`) |
| `departmentId` | String? | Ref vers `departments` (département sélectionné lors de l'onboarding) |
| `ministryId` | String? | Ref vers `ministries` (ministère sélectionné lors de l'onboarding) |
| `requestedRole` | String? | Rôle demandé : `DEPARTMENT_HEAD`, `DEPUTY`, `MINISTER`, `DISCIPLE_MAKER`, `REPORTER`, ou null (membre régulier) |
| `notes` | String? (Text) | Notes libres du demandeur |
| `createdAt` | DateTime | Date de soumission |
| `reviewedAt` | DateTime? | Date de traitement |
| `reviewedById` | String? | Ref vers `users` (administrateur traitant) |

#### `events`

Événements d'une église.

| Champ | Type | Description |
|---|---|---|
| `title` | String | Titre de l'événement |
| `type` | String | `CULTE`, `PRIERE`, `PARLONS_PAROLE`, `CONFERENCE` |
| `date` | DateTime | Date et heure |
| `churchId` | String | Ref vers `churches` |
| `allowAnnouncements` | Boolean | Autorise la soumission d'annonces pour cet événement (default: false) |
| `planningDeadline` | DateTime? | Date limite de modification du planning |
| `recurrenceRule` | String? | Règle de récurrence (format iCal RRULE) |
| `seriesId` | String? | ID de l'événement parent de la série (`null` sur le parent lui-même). Sans clé étrangère : quand le parent est supprimé ou retiré de la série, `promoteSeriesSuccessors` (`@/modules/planning`) promeut la prochaine occurrence en parent et y rattache les autres ; une occurrence restée seule devient indépendante (issue #849, migration de réparation `20261213090000_events_series_parent_repair`) |
| `isRecurrenceParent` | Boolean | Indique si cet événement est le parent d'une série |
| `trackedForDiscipleship` | Boolean | Événement suivi pour la présences discipolat (default: false) |
| `reportEnabled` | Boolean | Activation du compte-rendu pour cet événement (default: false) |
| `statsEnabled` | Boolean | Activation des stats départementales dans le CR (default: false) |

#### `event_departments`

Quels départements sont concernés par un événement.

| Champ | Type | Description |
|---|---|---|
| `eventId` | String | Ref vers `events` |
| `departmentId` | String | Ref vers `departments` |

Contrainte unique : `[eventId, departmentId]`

#### `plannings`

Statut d'un membre pour un département à un événement donné.

| Champ | Type | Description |
|---|---|---|
| `eventDepartmentId` | String | Ref vers `event_departments` |
| `memberId` | String | Ref vers `members` |
| `status` | ServiceStatus? | Statut (nullable = non renseigné) |
| `updatedAt` | DateTime | Dernière modification |

Contrainte unique : `[eventDepartmentId, memberId]`

#### `tasks`

Tâches définies par département (ex : "Animation debrief", "Accueil enfants"). Servent à structurer les responsabilités lors d'un événement.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `departmentId` | String | Ref vers `departments` |
| `name` | String | Nom de la tâche |
| `description` | String? (Text) | Description détaillée (optionnel) |
| `createdAt` | DateTime | Date de création |

Contrainte unique : `[departmentId, name]`

#### `task_assignments`

Affectation d'un membre à une tâche pour un événement donné.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `taskId` | String | Ref vers `tasks` (cascade delete) |
| `memberId` | String | Ref vers `members` |
| `eventId` | String | Ref vers `events` |
| `assignedAt` | DateTime | Date d'affectation |

Contrainte unique : `[taskId, eventId, memberId]`

#### `discipleships`

Relation de discipolat entre deux membres (disciple et faiseur de disciples). Un seul enregistrement actif par disciple par église.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `discipleId` | String | Ref vers `members` (le disciple) |
| `discipleMakerId` | String | Ref vers `members` (le faiseur de disciples courant) |
| `firstMakerId` | String | Ref vers `members` (premier faiseur de disciples — ne change jamais, sert pour la lignée) |
| `churchId` | String | Ref vers `churches` |
| `startedAt` | DateTime | Date de début de la relation (default: now) |

Contrainte unique : `[discipleId, churchId]` — un seul FD courant par disciple par église.

#### `discipleship_attendances`

Présences des membres suivis pour le discipolat lors des événements tracés (`trackedForDiscipleship = true`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `memberId` | String | Ref vers `members` |
| `eventId` | String | Ref vers `events` |
| `present` | Boolean | Présence effective (default: true) |

Contrainte unique : `[memberId, eventId]`

#### `event_reports`

Compte-rendu d'un événement. Un seul CR par événement.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `eventId` | String (unique) | Ref vers `events` (un seul CR par événement) |
| `churchId` | String | Ref vers `churches` |
| `speaker` | String? | Nom de l'orateur |
| `messageTitle` | String? | Titre du message |
| `notes` | String? (Text) | Notes générales du CR |
| `decisions` | String? (Text) | Décisions prises lors de l'événement |
| `authorId` | String? | Ref vers `users` (auteur du CR, nullable) |
| `createdAt` | DateTime | Date de création |
| `updatedAt` | DateTime | Dernière modification |

#### `event_report_sections`

Sections d'un compte-rendu, organisées par département ou libres. Chaque section peut contenir des statistiques JSON et des notes texte.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `reportId` | String | Ref vers `event_reports` (cascade delete) |
| `departmentId` | String? | Ref vers `departments` (null = section libre) |
| `label` | String | Libellé de la section |
| `position` | Int | Ordre d'affichage (default: 0) |
| `stats` | Json? | Statistiques spécifiques au département (structure libre) |
| `notes` | String? (Text) | Notes texte de la section |

#### `announcements`

Annonces soumises par les référents des départements ou ministères.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `submittedById` | String | Ref vers `users` (soumetteur) |
| `departmentId` | String? | Ref vers `departments` (optionnel) |
| `ministryId` | String? | Ref vers `ministries` (optionnel) |
| `title` | String | Titre de l'annonce |
| `content` | String (Text) | Contenu de l'annonce |
| `eventDate` | DateTime? | Date de l'événement concerné (optionnel) |
| `isSaveTheDate` | Boolean | Calculé auto : true si `eventDate` > 21 jours |
| `isUrgent` | Boolean | Marquée comme urgente |
| `channelInterne` | Boolean | Canal de diffusion interne |
| `channelExterne` | Boolean | Canal de diffusion externe (réseaux sociaux) |
| `status` | AnnouncementStatus | Statut : `EN_ATTENTE`, `EN_COURS`, `TRAITEE`, `ANNULEE` |
| `submittedAt` | DateTime | Date de soumission |
| `updatedAt` | DateTime | Dernière modification |

Index : `[churchId, status]`

#### `announcement_events`

Table de jointure Announcement ↔ Event (événements ciblés par l'annonce).

| Champ | Type | Description |
|---|---|---|
| `announcementId` | String | Ref vers `announcements` (cascade delete) |
| `eventId` | String | Ref vers `events` |

Clé primaire composite : `[announcementId, eventId]`

#### `requests`

Modèle unifié pour toutes les demandes : annonces (DIFFUSION_INTERNE, RESEAUX_SOCIAUX, VISUEL) et demandes métier (AJOUT_EVENEMENT, MODIFICATION_EVENEMENT, ANNULATION_EVENEMENT, MODIFICATION_PLANNING, DEMANDE_ACCES).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `type` | RequestType | Type de demande (voir enum ci-dessous) |
| `status` | RequestStatus | Statut (voir enum ci-dessous) |
| `title` | String | Titre de la demande |
| `payload` | Json | Données spécifiques au type (brief, eventId, changes, etc.) |
| `submittedById` | String | Ref vers `users` (soumetteur) |
| `departmentId` | String? | Ref vers `departments` (département source) |
| `ministryId` | String? | Ref vers `ministries` (ministère source) |
| `assignedDeptId` | String? | **Obsolète (spec 046)** — n'est plus renseigné à la création ; conservé pour compatibilité historique. Le destinataire d'une demande se déduit désormais de son `type` via `functionForRequestType` (`src/lib/department-functions.ts`), puis des départements portant actuellement cette fonction (`getFunctionDepartmentsMap`) — une demande suit la fonction, pas un département résolu une fois pour toutes |
| `announcementId` | String? | Ref vers `announcements` (si liée à une annonce) |
| `parentRequestId` | String? | Ref vers `requests` (auto-référentiel : lie un VISUEL à son canal parent) |
| `reviewNotes` | String? (Text) | Notes du traitant |
| `reviewedById` | String? | Ref vers `users` (traitant) |
| `reviewedAt` | DateTime? | Date de traitement |
| `executedAt` | DateTime? | Date d'exécution automatique (demandes métier) |
| `executionError` | String? (Text) | Message d'erreur si exécution échouée |
| `submittedAt` | DateTime | Date de soumission |
| `updatedAt` | DateTime | Dernière modification |

Index : `[churchId, type, status]`, `[assignedDeptId, status]`

#### `team_events`

Rendez-vous internes à un département (répétition, réunion, formation), distincts des
événements d'église : ni planning de service, ni compte rendu, ni audio/médias/salles (spec 044,
issue #522).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `departmentId` | String | Ref vers `departments` (`onDelete: Cascade`) |
| `title` | String | Titre |
| `startsAt` | DateTime | Début |
| `endsAt` | DateTime | Fin |
| `location` | String? | Lieu (optionnel) |
| `description` | String? (Text) | Description (optionnel) |
| `recurrenceRule` | String? | `"weekly"` \| `"biweekly"` \| `"monthly"` — mêmes valeurs que `events.recurrenceRule` |
| `seriesId` | String? | Id de la première occurrence de la série ; toutes les occurrences (la première comprise) partagent ce `seriesId` — schéma « plat », distinct du couple `seriesId`/`isRecurrenceParent` de `events` |
| `createdById` | String | Ref vers `users` |
| `createdAt` | DateTime | Date de création |
| `updatedAt` | DateTime | Dernière modification |

Index : `[churchId]`, `[departmentId, startsAt]`, `[seriesId]`

> Visibilité : gérée par `planning:department`/`planning:edit` + `requireDepartmentAccess`
> (aucune permission propre). Visible en lecture seule par les membres du département dans leur
> agenda personnel via un périmètre d'**appartenance** distinct du périmètre de responsabilité
> ci-dessus — voir [ADR-0013](adr/0013-perimetre-appartenance-lecture-seule.md).

#### `absences`

Indisponibilité déclarée par ou pour un STAR, sur deux axes de ciblage indépendants (spec 050,
issue #557) : **quand** (`kind`) et **pour quels départements** (`allDepartments`). Les valeurs
par défaut (`kind: PERIOD`, `allDepartments: true`) reproduisent le comportement d'avant la
spec 050 — aucune migration de données n'a été nécessaire.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `memberId` | String | Ref vers `members` (STAR concerné, cascade delete) |
| `churchId` | String | Ref vers `churches` |
| `kind` | `AbsenceKind` | `PERIOD` (période) ou `EVENTS` (liste d'événements précis) |
| `startDate` / `endDate` | DateTime? | Renseignés ssi `kind = PERIOD`, nuls ssi `kind = EVENTS` |
| `allDepartments` | Boolean | `true` = tous les départements actuels du STAR (y compris ceux rejoints après coup, calculé à la lecture) ; `false` = ciblage explicite via `targetDepartments` |
| `reason` | String? (Text) | Motif (optionnel) |
| `status` | `AbsenceStatus` | `ACTIVE` \| `CANCELLED` |
| `createdById` / `cancelledById` | String / String? | Ref vers `users` |
| `createdAt` / `updatedAt` / `cancelledAt` | DateTime | Horodatages |

Relations : `backups` (`AbsenceBackup[]`), `targetDepartments` (`AbsenceDepartment[]`),
`targetEvents` (`AbsenceEvent[]`).

La couverture effective (« cette absence s'applique-t-elle à ce département/cet événement ? »)
n'est jamais dénormalisée : elle se calcule à la lecture via `absenceCovers`/`absenceCoverageWhere`
(`src/modules/planning/services/absence-targeting.ts`), seule source de vérité utilisée par le
badge de planning, la détection de conflits, l'avertissement d'ouverture/fermeture, la visibilité
et l'export. Un événement déplacé ou un STAR qui change de département sont donc reflétés sans
écriture supplémentaire.

#### `absence_departments`

Départements explicitement visés par une absence ciblée (`allDepartments = false`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `absenceId` | String | Ref vers `absences` (`onDelete: Cascade`) |
| `departmentId` | String | Ref vers `departments` (`onDelete: Cascade`) |

Contrainte unique : `[absenceId, departmentId]`.

#### `absence_events`

Événements précis visés par une absence ciblée (`kind = EVENTS`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `absenceId` | String | Ref vers `absences` (`onDelete: Cascade`) |
| `eventId` | String? | Ref vers `events` (`onDelete: SetNull`) — `NULL` si l'événement a été supprimé |
| `eventTitle` | String | Instantané du titre au moment du ciblage |
| `eventDate` | DateTime | Instantané de la date au moment du ciblage |

L'instantané (`eventTitle`/`eventDate`) sert uniquement à afficher « événement supprimé » dans
l'historique quand `eventId` est `NULL` — jamais à calculer un effet sur le planning : tant que
l'événement existe, sa date est relue en direct sur `events.date` (l'absence suit l'événement
s'il est déplacé). Contrainte unique : `[absenceId, eventId]`.

> **Visibilité** (spec 050) : un responsable de département/ministre ne voit une absence ciblée
> que si l'un de ses départements est concerné (`absenceVisibilityWhere`) — une absence ciblée
> uniquement sur des départements hors de son périmètre lui est invisible, y compris s'il gérait
> le STAR par ailleurs.

#### `absence_backups`

Inchangé par la spec 050 — voir le modèle `AbsenceBackup` du schéma pour le détail des deux
types (`STAR` / `RESPONSIBLE`).

#### Disponibilités (spec 058, ADR-0020)

La disponibilité d'un STAR est **dérivée**, jamais stockée comme statut de planning. Ordre de
précédence, pour un événement et un département : réponse explicite > période d'indisponibilité
active (`absences` de type `PERIOD`) > « Sans réponse » si la disponibilité a été demandée (en
retard après l'échéance : compte comme indisponible) > « Non demandée ».

| Table | Rôle | Clés |
|---|---|---|
| `availability_settings` | Réglage par église : `enabled` (défaut `true`), `openMonthsBefore` (2), `closeDaysBefore` (7), `relanceDaysBefore` (3), `planningNoticeDelayMinutes` (15, de 5 à 120 : délai avant l'envoi des changements de planning, spec 060). Aucune ligne = valeurs par défaut | `churchId` unique |
| `availability_collections` | Collecte commune d'un mois : `openedAt`, `closesAt` (figée à l'ouverture), `notifiedAt`, `relanceSentAt` | unique `[churchId, month]` |
| `availability_responses` | Réponse `AVAILABLE` / `IF_NEEDED` / `UNAVAILABLE` d'un STAR pour un événement et un département ; `enteredById` renseigné si saisie par un tiers | unique `[memberId, eventId, departmentId]` |
| `availability_asks` | Demande ciblée (`EVENT_ADDED`, `EVENT_MOVED`, `LEADER`) : `dueAt`, `notifiedAt`, `relanceSentAt`, `manualRelanceAt` | unique `[eventId, departmentId]` |
| `availability_reminder_logs` | Garde-fou : une seule relance par STAR, événement et jour | unique `[memberId, eventId, sentOn]` |
| `planning_change_notices` | Changement de planning en attente de notification regroupée (spec 060) : `previousStatus` (statut d'avant la première modification de la fenêtre, `null` = absent) et `lastChangedAt` (alignée sur toutes les lignes du STAR). Supprimée à l'envoi. **Sans relations** : survit au retrait d'un département, ne bloque aucune suppression de structure ; une ligne orpheline est écartée à l'envoi | unique `[memberId, eventId, departmentId]` |
| `service_withdrawals` | Désistement d'un STAR sur un service (spec 061) : le STAR est retiré du planning à la création, `originalStatus` garde le statut repris par le remplaçant (ou restauré à l'annulation) ; `status` `PENDING` (à remplacer) / `REPLACED` / `CANCELLED` / `CLOSED`, `message`, `replacementMemberId`, `relanceSentAt` (relance unique 48 h avant), `absenceId` (période d'absence à l'origine du désistement, spec 062 — `SET NULL` à la suppression de l'absence). Cascade sur l'événement, le département et le membre désisté | index `[eventId, departmentId, status]`, `[memberId, status]`, `[churchId, status]`, `[absenceId, status]` |

**Reprise (migration `add_availability_collection`)** : les absences `EVENTS` actives deviennent
des réponses `UNAVAILABLE` (puis sont supprimées) et les plannings `INDISPONIBLE` deviennent des
réponses `UNAVAILABLE` sans auteur (puis sont supprimés). `ServiceStatus.INDISPONIBLE` et
`AbsenceKind.EVENTS` restent dans les enums pour l'historique, mais ne sont plus écrits ni créés.

#### `member_departments`

Rattachement d'une fiche STAR à un département (appartenance). Un membre peut appartenir à plusieurs départements, dont un seul est marqué principal. Cette chaîne d'appartenance est distincte du périmètre de responsabilité (`user_departments`, voir ADR-0009 et ADR-0013).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `memberId` | String | Ref vers `members` (cascade delete) |
| `departmentId` | String | Ref vers `departments` |
| `isPrimary` | Boolean | Département principal du membre (défaut `false`) |

Unicité : `[memberId, departmentId]`

#### `department_notices`

Consigne rédigée par un département pour un événement donné (texte libre). Une seule consigne par couple département × événement.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `departmentId` | String | Ref vers `departments` (cascade delete) |
| `eventId` | String | Ref vers `events` (cascade delete) |
| `content` | String (Text) | Contenu de la consigne |
| `authorId` | String | Ref vers `users` (auteur) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[eventId]` ; unicité : `[departmentId, eventId]`

#### `welcome_duty_families`

Famille inscrite dans le pool de rotation du service d'accueil (module service d'accueil). `familyId` est l'identifiant de la famille dans l'application externe `familles.iccrennes.fr`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `familyId` | Int | Identifiant de la famille dans `familles.iccrennes.fr` |
| `familyName` | String (VarChar 100) | Nom de la famille |
| `active` | Boolean | Famille active dans la rotation (défaut `true`) |
| `createdAt` | DateTime | Date de création |

Index : `[churchId]` ; unicité : `[churchId, familyId]`

#### `welcome_duty_assignments`

Affectation d'une famille du pool au service d'accueil d'un événement. Une famille ne peut être affectée qu'une fois à un même événement.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `eventId` | String | Ref vers `events` (cascade delete) |
| `welcomeDutyFamilyId` | String | Ref vers `welcome_duty_families` (cascade delete) |
| `note` | String? (VarChar 500) | Note libre |
| `createdAt` | DateTime | Date de création |

Index : `[churchId]` ; unicité : `[eventId, welcomeDutyFamilyId]`

#### `opening_closing_assignments`

Affectation d'un membre au service d'ouverture ou de fermeture de l'église pour un événement (spec 041).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `eventId` | String | Ref vers `events` (cascade delete) |
| `slot` | `DutySlot` | `OPENING` \| `CLOSING` |
| `memberId` | String | Ref vers `members` (cascade delete) |
| `note` | String? (VarChar 500) | Note libre |
| `createdById` | String | Ref vers `users` (auteur de l'affectation) |
| `createdAt` | DateTime | Date de création |

Index : `[churchId]`, `[memberId]` ; unicité : `[eventId, slot, memberId]`

#### `announcement_sheets`

Feuille d'annonces d'un culte (spec 040) : une seule par événement, remplacée à chaque dépôt (le fichier S3 précédent est supprimé, pas d'historique versionné). Types acceptés : PDF ou docx, 20 Mo maximum.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `eventId` | String | Ref vers `events` (cascade delete), unique |
| `key` | String | Clé de l'objet dans le stockage S3 |
| `filename` | String | Nom du fichier d'origine |
| `mimeType` | String | Type MIME |
| `uploadedById` | String | Ref vers `users` |
| `uploadedAt` | DateTime | Date de dépôt |

Index : `[churchId]` ; unicité : `[eventId]`

### Enums

#### `Role`

```
SUPER_ADMIN      # Acces a toutes les eglises
ADMIN            # Admin d'une eglise
SECRETARY        # Secretariat d'une eglise
MINISTER         # Responsable d'un ministere
DEPARTMENT_HEAD  # Responsable d'un ou plusieurs departements
DISCIPLE_MAKER   # Faiseur de disciples (acces aux fonctionnalites de discipolat)
REPORTER         # Rapporteur (acces a la saisie des comptes-rendus)
STAR             # Membre actif (acces uniquement a son planning personnel via MemberUserLink)
```

#### `ServiceStatus`

```
EN_SERVICE          # Present et en service
EN_SERVICE_DEBRIEF  # En service + animateur du debrief (max 1 par dept/event)
INDISPONIBLE        # Historique : n'est plus écrit (spec 058) — voir « Disponibilités »
REMPLACANT          # Remplace un membre indisponible
```

#### Fonctions départementales (`department.function`)

Champ `String?` sur le modèle `Department` (plus un enum Prisma depuis v1.0). Valeurs conventionnelles :

```
SECRETARIAT       # Departement traitant les diffusions internes et demandes
COMMUNICATION     # Departement traitant les publications reseaux sociaux
PRODUCTION_MEDIA  # Departement traitant les demandes de visuels
CAPTATION_AUDIO   # Departement de captation audio — pilote isCaptureTeamMember/Lead (module audio)
VIE_DES_STAR      # Pole Vie des STAR — recoit et oriente les candidatures au service (module serving)
```

Des valeurs personnalisées sont possibles. Un seul département par fonction et par église. Assigné via `PATCH /api/departments/[id]`. Constantes définies dans `src/lib/department-functions.ts`.

#### `MemberLinkRequestStatus`

```
PENDING   # Demande en attente de traitement
APPROVED  # Demande approuvee — lien cree
REJECTED  # Demande rejetee (motif dans rejectReason)
```

#### `AnnouncementStatus`

```
EN_ATTENTE  # Annonce soumise, en attente de traitement
EN_COURS    # En cours de traitement
TRAITEE     # Traitement termine
ANNULEE     # Annulee
```

#### `RequestType`

```
DIFFUSION_INTERNE      # Annonce : diffusion interne (Secretariat)
RESEAUX_SOCIAUX        # Annonce : publication reseaux sociaux (Communication)
VISUEL                 # Annonce : creation d'un visuel (Production Media) — enfant auto
AJOUT_EVENEMENT        # Demande : ajouter un evenement au planning
MODIFICATION_EVENEMENT # Demande : modifier un evenement existant
ANNULATION_EVENEMENT   # Demande : annuler un evenement
MODIFICATION_PLANNING  # Demande : modifier le statut d'un membre dans un planning
DEMANDE_ACCES          # Demande : attribuer un role a un utilisateur
```

#### `RequestStatus`

```
EN_ATTENTE   # Recue, en attente de traitement
EN_COURS     # Traitement en cours (annonces)
APPROUVEE    # Validee (demandes metier, avant execution)
EXECUTEE     # Execution automatique reussie
LIVRE        # Livree manuellement (annonces)
REFUSEE      # Refusee (note obligatoire)
ANNULE       # Annulee par le soumetteur ou en cascade
ERREUR       # Echec de l'execution automatique
```

#### `AbsenceKind`

```
PERIOD  # Absence sur une plage de dates (defaut, retro-compatible)
EVENTS  # Historique : plus créé (spec 058), repris en réponses de disponibilité
```

#### `AbsenceBackupType`

Type de remplaçant/relais désigné sur une absence (`absence_backups.type`).

| Valeur | Description |
|---|---|
| `STAR` | Le relais est un STAR (`memberId` renseigné) |
| `RESPONSIBLE` | Le relais est un responsable (`userChurchRoleId` renseigné) |

#### `AvailabilityAnswer`

Réponse de disponibilité d'un membre pour un événement et un département (`availability_responses.answer`, spec 058, ADR-0020).

| Valeur | Description |
|---|---|
| `AVAILABLE` | Disponible |
| `IF_NEEDED` | Disponible en cas de besoin |
| `UNAVAILABLE` | Indisponible |

#### `AvailabilityAskReason`

Motif d'une demande de disponibilité ciblée (`availability_asks.reason`, spec 058).

| Valeur | Description |
|---|---|
| `EVENT_ADDED` | Un événement a été ajouté |
| `EVENT_MOVED` | Un événement a été déplacé |
| `LEADER` | Demande émise à l'initiative d'un responsable |

#### `ServiceWithdrawalStatus`

État d'un désistement d'un STAR sur un service (`service_withdrawals.status`, spec 061).

| Valeur | Description |
|---|---|
| `PENDING` | Désistement ouvert, en attente de remplacement (valeur par défaut) |
| `REPLACED` | Un remplaçant a repris le service |
| `CANCELLED` | Désistement annulé (statut d'origine restauré) |
| `CLOSED` | « Ne pas remplacer » : le service n'est plus à remplacer, le STAR désisté en est informé |

#### `DutySlot`

| Valeur | Description |
|---|---|
| `OPENING` | Service d'ouverture de l'église |
| `CLOSING` | Service de fermeture de l'église |

### Module Média

#### `media_events`

Galerie photos liée à un événement planning (ou autonome).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `name` | String | Nom de l'événement média |
| `date` | DateTime | Date de l'événement |
| `description` | String? (Text) | Description optionnelle |
| `status` | MediaEventStatus | Statut : `DRAFT`, `PENDING_REVIEW`, `REVIEWED`, `ARCHIVED` |
| `planningEventId` | String? (unique) | Ref vers `events` (lien optionnel au planning) |
| `createdById` | String | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `media_photos`

Photos appartenant à un événement média.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `mediaEventId` | String | Ref vers `media_events` (cascade delete) |
| `filename` | String | Nom du fichier original |
| `mimeType` | String | Type MIME (image/jpeg, image/webp…) |
| `size` | Int | Taille en octets |
| `width` / `height` | Int? | Dimensions en pixels |
| `originalKey` | String | Clé S3 de l'original (JPEG haute résolution) |
| `thumbnailKey` | String | Clé S3 du thumbnail (WebP 400px) |
| `status` | MediaPhotoStatus | Statut de validation |
| `validatedAt` | DateTime? | Date de validation |
| `validatedBy` | String? | Identifiant du validateur (token ou user) |
| `uploadedAt` | DateTime | Date d'upload |

#### `media_projects`

Conteneur de fichiers de production (vidéos, visuels) sans lien planning.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `name` | String | Nom du projet |
| `description` | String? (Text) | Description optionnelle |
| `createdById` | String | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `media_files`

Fichier de production (vidéo ou visuel) appartenant à un projet.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `mediaProjectId` | String | Ref vers `media_projects` (cascade delete) |
| `type` | MediaFileType | `VIDEO`, `VISUAL`, `PHOTO` |
| `status` | MediaFileStatus | Statut du workflow de production |
| `filename` | String | Nom du fichier |
| `mimeType` | String | Type MIME |
| `size` | Int | Taille en octets |
| `width` / `height` | Int? | Dimensions (visuels) |
| `duration` | Int? | Durée en secondes (vidéos) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `media_file_versions`

Versions successives d'un fichier de production.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `mediaFileId` | String | Ref vers `media_files` (cascade delete) |
| `versionNumber` | Int | Numéro de version (auto-incrémenté par fichier) |
| `originalKey` | String | Clé S3 du fichier |
| `thumbnailKey` | String | Clé S3 du thumbnail / première frame |
| `notes` | String? (Text) | Notes de la version |
| `createdById` | String? | Ref vers `users` |
| `createdAt` | DateTime | Date de création |

#### `media_comments`

Commentaires de révision sur un fichier, avec support des timecodes vidéo.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `mediaFileId` | String | Ref vers `media_files` (cascade delete) |
| `type` | MediaCommentType | `GENERAL` ou `TIMECODE` |
| `content` | String (Text) | Contenu du commentaire |
| `timecode` | Int? | Position en secondes (si `TIMECODE`) |
| `parentId` | String? | Ref vers `media_comments` (réponses imbriquées, cascade delete) |
| `authorId` | String? | Ref vers `users` (null si commentaire externe) |
| `authorName` | String? | Nom affiché (commentaires externes) |
| `authorImage` | String? | Avatar (commentaires externes) |
| `createdAt` | DateTime | Date de création |

#### `media_share_tokens`

Tokens de partage sans authentification. Donne accès à un événement ou un projet.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `token` | String (unique) | Token aléatoire (URL-safe) |
| `type` | MediaTokenType | `GALLERY`, `MEDIA`, `VALIDATOR`, `PREVALIDATOR` |
| `label` | String? | Étiquette (ex : "Familles") |
| `churchId` | String? | Ref vers `churches` (cascade delete) : église propriétaire, pour lister les partages actifs (spec 049) |
| `mediaEventId` | String? | Ref vers `media_events` (exclusif avec `mediaProjectId`, cascade delete) |
| `mediaProjectId` | String? | Ref vers `media_projects` (exclusif avec `mediaEventId`, cascade delete) |
| `expiresAt` | DateTime? | Expiration (null = illimité) |
| `config` | Json? | Paramètres du partage (sélection, sources d'une collection ; `photoIds`/`fileIds` facultatifs limitent une collection aux médias choisis dans la galerie, spec 080) |
| `lastUsedAt` | DateTime? | Dernière utilisation |
| `usageCount` | Int | Nombre d'utilisations (default: 0) |
| `createdAt` | DateTime | Date de création |

#### Module MCP — assistants IA (spec 081, ADR-0029)

Koinonia est serveur d'autorisation OAuth 2.1 pour ses propres connexions MCP. Aucun jeton n'est
stocké en clair : seule son empreinte SHA-256.

| Table | Rôle |
|---|---|
| `mcp_clients` | Assistants enregistrés dynamiquement (RFC 7591) : `clientId`, nom déclaré, `redirectUris` exactes (https ou boucle locale). Clients publics, sans secret ; supprimés après 7 jours s'ils n'ont aucune connexion |
| `mcp_grants` | Connexion = un compte (`userId`), une église (`churchId`), un client ; `scope` (`read`, ou `read write` si la personne a coché les actions confirmées — lot 2), `lastUsedAt`, `revokedAt`/`revokedById` |
| `mcp_tokens` | `kind` `CODE` (5 min, PKCE `codeChallenge`, `redirectUri`), `ACCESS` (1 h) ou `REFRESH` (90 jours, rotation) ; `hash` unique, `usedAt` pour l'usage unique (rejeu ⇒ connexion révoquée) |
| `mcp_confirmations` | Action en attente de l'accord de la personne (lot 2) : `grantId`, `action` (`declare_unavailability`, `answer_service`), `hash` unique du jeton `kmx_` (empreinte seule), `payload` (ce qui sera exécuté, figé à l'aperçu), `expiresAt` (5 min), `usedAt` (usage unique, prise atomique) ; purgé par `mcp-maintenance` |
| `mcp_settings` | Interrupteur d'instance (ligne `singleton`, absente = coupé) |
| `mcp_church_settings` | Interrupteur par église (absent = coupé) |
| `mcp_calls` | Journal sans contenu : connexion, compte, église, outil, issue (`answered`, `refused`, `error`, `limited`), date ; purgé après 12 mois (tâche `mcp-maintenance`) |

#### `media_gallery_grants`

Accès nominatifs à la galerie médias (spec 080) : parcourir et télécharger, sans partager.
Donnés par un Admin ou un Ministre d'un ministère qui porte une équipe Photos, Production Média
ou Communication ; valides tant que `expiresAt` est nul ou futur (évalué à la lecture, sans
tâche planifiée). Historique dans `audit_logs` (`entityType: "MediaGalleryGrant"`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` (cascade delete) |
| `userId` | String | Ref vers `users`, personne autorisée (cascade delete) ; unique avec `churchId` |
| `grantedById` | String? | Ref vers `users`, dernière personne ayant donné ou prolongé l'accès (set null) |
| `expiresAt` | DateTime? | Fin de l'accès (null = sans date de fin) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `media_zip_jobs`

Jobs asynchrones de génération de ZIP pour le téléchargement groupé.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `mediaEventId` | String | Ref vers `media_events` |
| `status` | MediaJobStatus | `PENDING`, `PROCESSING`, `COMPLETED`, `FAILED` |
| `downloadKey` | String? | Clé S3 du ZIP généré |
| `error` | String? (Text) | Message d'erreur si échec |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `media_settings`

Paramètres globaux du module média par église (singleton par église).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String (unique) | Ref vers `churches` |
| `logoKey` | String? | Clé S3 du logo |
| `faviconKey` | String? | Clé S3 du favicon |
| `retentionDays` | Int? | Rétention en jours (null = indéfinie) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

### Enums média

#### `MediaEventStatus`
```
DRAFT          # Brouillon — en cours d'alimentation
PENDING_REVIEW # En revision — soumis aux validateurs
REVIEWED       # Valide
ARCHIVED       # Archive
```

#### `MediaPhotoStatus`
```
PENDING      # En attente de validation
APPROVED     # Approuvee
REJECTED     # Rejetee
PREVALIDATED # Pre-validee (par un PREVALIDATOR)
PREREJECTED  # Pre-rejetee (par un PREVALIDATOR)
```

#### `MediaFileType`
```
VIDEO   # Fichier video (MP4, MOV, WebM)
VISUAL  # Visuel statique (JPEG, PNG, WebP, SVG, PDF)
PHOTO   # Photo (usage galerie)
```

#### `MediaFileStatus`
```
DRAFT              # Brouillon — upload en cours ou non soumis
IN_REVIEW          # En cours de revision
REVISION_REQUESTED # Revision demandee par le reviseur
FINAL_APPROVED     # Valide final
REJECTED           # Rejete
PENDING            # En attente (intermediaire)
APPROVED           # Approuve (intermediaire)
PREVALIDATED       # Pre-valide
PREREJECTED        # Pre-rejete
```

#### `MediaCommentType`
```
GENERAL   # Commentaire general sur le fichier
TIMECODE  # Commentaire ancre a une position temporelle
```

#### `MediaTokenType`
```
GALLERY      # Galerie lecture seule (/media/g/[token])
MEDIA        # Telechargement photos approuvees (/media/d/[token])
VALIDATOR    # Validation/rejet des photos (/media/v/[token])
PREVALIDATOR # Pre-validation sans approbation finale (/media/v/[token])
```

#### `MediaJobStatus`
```
PENDING    # En attente de traitement
PROCESSING # En cours de generation
COMPLETED  # ZIP genere et disponible
FAILED     # Echec de generation
```

### Module Audio

Publication des enregistrements de culte (le traitement `PROBE`/`RENDER` est asynchrone : la
table `audio_jobs` est le **seul canal** entre l'application et le worker, voir
[ADR-0007](adr/0007-worker-hors-nextjs-table-jobs.md)) et bibliothèque d'écoute ouverte à tout
membre (spec 021), servie depuis un cache disque local
([ADR-0008](adr/0008-cache-disque-renditions-audio.md)). Une église peut aussi ouvrir sa
bibliothèque publiée à une autre église de la plateforme (`audio_library_shares`, spec 036) :
octroi dirigé, sans passer par l'annuaire des églises (réservé à l'administration de la
plateforme).

#### `audio_settings`

Configuration du module par église.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String (unique) | Ref vers `churches` |
| `defaultCoverKey` | String? | Pochette par défaut (clé S3) |
| `sequenceTemplate` | Json? | Noms de séquences usuels proposés au nommage |

> Le département de captation audio n'est plus une colonne dédiée ici — depuis la spec 021, il
> se pilote via `departments.function = "CAPTATION_AUDIO"` (voir `departments` ci-dessous),
> ramené dans le mécanisme commun des fonctions de département (`SECRETARIAT`, `COMMUNICATION`…).
> Migration `move_capture_department_to_function` : les données existantes sont reportées avant
> la suppression de la colonne.

#### `audio_services`

Un culte enregistré.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String | Ref vers `churches` |
| `planningEventId` | String? (unique) | Rattachement facultatif à un événement planning |
| `serviceDate` | DateTime | Saisie si aucun `planningEventId` |
| `title` / `speaker` | String? | Titre et prédicateur |
| `series` | String? | Nom de la série / podcast d'origine (import Audiobookshelf, spec 022) — `null` hors série |
| `type` | String | Nomenclature `EVENT_TYPES` (`@/lib/event-types`) — recopiée depuis `Event.type` au dépôt/rattachement, saisie sinon (default: `AUTRE`) |
| `coverKey` | String? | Pochette spécifique, sinon `AudioSettings.defaultCoverKey` |
| `status` | AudioServiceStatus | `DRAFT`, `PENDING_REVIEW`, `READY`, `PUBLISHED`, `UNPUBLISHED` |
| `publishedAt` / `publishedById` | DateTime? / String? | Horodatage et auteur de la publication |
| `openCount` | Int | Nombre d'ouvertures du lien public |

#### `audio_sources`

Fichier déposé. Un seul `kind` est émis en P1 : `SEQUENCE`.

| Champ | Type | Description |
|---|---|---|
| `serviceId` | String | Ref vers `audio_services` |
| `kind` | AudioSourceKind | `SEQUENCE` (P1) ; `MIX`, `ENVELOPES`, `SOURCE` réservés |
| `channelKey` | String? | `null` pour `MIX`/`SEQUENCE` ; nom du canal pour `ENVELOPES`/`SOURCE` (P2) |
| `s3Key` | String(512) | Clé S3 — nommée d'après l'id de la source |
| `originalFilename` | String(255)? | Nom du fichier tel que déposé, affiché pendant le nommage |
| `uploadId` | String(255)? | Identifiant du multipart S3 en cours (reprise après coupure) |
| `etag` | String(255)? | ETag S3 final — base du `sourceHash` (idempotence du rendu) |
| `durationMs` / `sizeBytes` | Int? / BigInt? | Renseignés par le job `PROBE` / à l'envoi |
| `uploadStatus` | String | `PENDING` puis `DONE` |
| `purgeableAt` | DateTime? | Archive FLAC, purge manuelle (P2, réservé) |

> `sizeBytes` est un `BigInt` : il **doit** être converti avant toute sérialisation JSON
> (`toJsonSafeAudioSource`), `NextResponse.json` ne sachant pas sérialiser ce type.

#### `audio_segments`

Séquence nommée et ordonnée au sein d'un culte.

| Champ | Type | Description |
|---|---|---|
| `serviceId` | String | Ref vers `audio_services` |
| `sourceId` | String? (unique) | Ref vers `audio_sources` (P1 : toujours renseigné) |
| `order` | Int | Rang d'affichage — unique par culte |
| `kind` | AudioSegmentKind | `SEQUENCE` (publiée) ou `DISCARDED` (non diffusée) |
| `title` | String | Nom saisi (modèle ou libre) |
| `startMs` / `endMs` | Int | `0` et durée de la source en P1 (découpage en P1.5) |
| `confidence` | Float? | Confiance de la détection automatique (P2) ; `null` en P1 (placement manuel) |
| `detectedBy` | String? | `"deposit"` en P1 ; `"manual"` en P1.5 ; nom de l'algo en P2 |
| `playCount` | Int | Nombre d'écoutes |

#### `audio_renditions`

Rendu sonore normalisé d'un segment (une par segment).

| Champ | Type | Description |
|---|---|---|
| `segmentId` | String (unique) | Ref vers `audio_segments` |
| `s3Key` | String(512) | MP3 normalisé |
| `lufs` / `truePeakDb` | Float | Niveau cible (−16 LUFS) et crête vraie mesurée |
| `sourceHash` | String | Hash de l'ETag source — évite de re-rendre à l'identique |

#### `audio_jobs`

File de traitement consommée par le worker via `SELECT … FOR UPDATE SKIP LOCKED`.

| Champ | Type | Description |
|---|---|---|
| `serviceId` | String | Ref vers `audio_services` |
| `type` | AudioJobType | `PROBE`, `RENDER` (P1) ; `ALIGN`, `TRANSCRIBE` réservés |
| `status` | AudioJobStatus | `PENDING`, `RUNNING`, `DONE`, `FAILED` |
| `attempts` | Int | 3 tentatives avant `FAILED` |
| `leasedUntil` | DateTime? | Bail (30 min) — permet la reprise si le worker meurt en plein rendu |
| `payload` / `error` | Json? / Text? | Paramètres du job et message d'échec |

#### `audio_share_tokens`

| Champ | Type | Description |
|---|---|---|
| `serviceId` | String | Ref vers `audio_services` |
| `segmentId` | String? | `null` = lien vers le culte entier ; sinon lien direct vers une séquence |
| `token` | String (unique) | Utilisé par `/ecouter/[token]` |
| `revokedAt` | DateTime? | Dépublier révoque les liens déjà partagés |

#### `audio_service_templates`

Déroulés types par église et type d'événement (`sequenceNames`, `mixingProfile` réservé P2).

#### `audio_library_shares`

Octroi **dirigé** d'une église (propriétaire) à une autre (invitée) : la bibliothèque des cultes
publiés de la première devient visible dans l'espace « (re)Écouter » de la seconde (spec 036).
Geste unilatéral et volontaire — pas de hiérarchie entre églises, pas de réciprocité automatique
(ouvrir A → B ne donne aucun accès de B vers A).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `ownerChurchId` | String | Ref vers `churches` (cascade delete) — église qui ouvre sa bibliothèque |
| `guestChurchId` | String | Ref vers `churches` (cascade delete) — église qui reçoit l'accès en lecture |
| `createdAt` | DateTime | Date d'octroi |

Contraintes : `[ownerChurchId, guestChurchId]` unique (pas de doublon pour un même couple) ;
`onDelete: Cascade` sur les deux relations vers `churches` (supprimer l'église propriétaire ou
l'église invitée supprime le partage). Index sur `guestChurchId` — lecture chaude « qui m'a
ouvert sa bibliothèque ? », interrogée à chaque chargement de la bibliothèque d'écoute pour
calculer la liste d'églises accessibles.

> Le partage référence l'**église** (`ownerChurchId`/`guestChurchId`), jamais son `slug` : un
> renommage de l'identifiant public d'une église (voir `churches` ci-dessus) ne rompt donc aucun
> partage déjà noué. L'auteur de l'octroi n'est pas stocké dans cette table — la trace nommée
> exigée par la spec est portée par `audit_logs` (`entityType: "AudioLibraryShare"`, `churchId`
> = église propriétaire), à l'ouverture comme à la révocation.

### Enums audio

#### `AudioServiceStatus`
```
DRAFT          # Depot incomplet ou en cours
PENDING_REVIEW # Sources deposees, en attente de nommage
READY          # Nommage valide, rendu en cours
PUBLISHED      # Lien public actif
UNPUBLISHED    # Depublie — liens partages inoperants
```

> Le dépôt reste éditable (redéposer, supprimer une séquence, renommer/réordonner) dans tous
> ces statuts **sauf `PUBLISHED`** — voir `EDITABLE_SERVICE_STATUSES` dans
> `src/modules/audio/services/service.ts`. `READY` en fait partie : un rendu peut échouer (objet
> S3 absent, ffmpeg en erreur) et laisser le culte bloqué dans cet état sans jamais atteindre
> `PUBLISHED` — sans cela, aucune correction ni sortie par l'interface n'était possible.

#### `AudioSourceKind`
```
SEQUENCE  # Sequence deja mixee, deposee telle quelle (seul kind emis en P1)
MIX       # Mix stereo a decouper (P1.5, reserve)
ENVELOPES # Enveloppes d'energie par canal (P2, reserve)
SOURCE    # Multipiste FLAC archive (P2, reserve)
```

#### `AudioSegmentKind`
```
SEQUENCE  # Publiee
DISCARDED # Marquee non diffusee (repetition, temps mort)
```

#### `AudioJobType`
```
PROBE      # Duree + niveau
RENDER     # loudnorm (−16 LUFS) + reencodage MP3
ALIGN      # Detection des frontieres (P2, reserve)
TRANSCRIBE # Transcription (P3, reserve)
```

#### `AudioJobStatus`
```
PENDING # En attente de bail
RUNNING # Bail pris par un worker
DONE    # Termine
FAILED  # Echec apres 3 tentatives
```

### Module Suivi pastoral et agenda pastoral (`care`, `agenda`)

#### `care_companions`

Exception déclarée au vivier calculé des accompagnants STAR des demandes de rendez-vous pastoral
et des suivis de nouveaux convertis (spec 056). Sans ligne pour un utilisateur, la règle par
défaut s'applique : membre d'un département MSDP (par fiche STAR ou par responsabilité) =
accompagnant possible. Voir `src/modules/care/services/companions.ts`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` (cascade delete) |
| `userId` | String | Ref vers `users` (cascade delete) — unique par église (`@@unique([churchId, userId])`) |
| `mode` | CareCompanionMode | `ADDED` (ajouté hors MSDP, ou gardé après départ) ou `EXCLUDED` (membre MSDP écarté) |
| `createdById` | String? | Ref vers `users`, qui a déclaré l'exception (`SetNull`) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `pastoral_profiles`

Profil pastoral d'une église (pasteur, assistant, berger), éventuellement lié à un compte utilisateur. Destinataire des entrées d'agenda et accompagnant possible d'une demande de rendez-vous ou d'un suivi de nouveau converti ; peut aussi être le responsable pastoral ou le superviseur d'une église (`churches.responsibleProfileId` / `supervisorProfileId`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `name` | String | Nom affiché |
| `email` | String? | Email du profil |
| `role` | `PastoralRole` | `PASTEUR` \| `ASSISTANT_PASTEUR` \| `BERGER` |
| `userId` | String? | Ref vers `users` (compte lié, optionnel) |
| `createdAt` | DateTime | Horodatage de création |

Relations : `agenda_entries`, `appointment_requests`, `msdp_follow_ups` (accompagnant), églises dont il est responsable ou superviseur.

#### `appointment_requests`

Demande de rendez-vous pastoral (module `care`, spec 052). Cycle : qualification par le référent, affectation à un accompagnant (profil pastoral **ou** membre du département MSDP, exclusif — vérifié par le service), planification, puis clôture avec une issue consignée. Peut naître d'une demande d'accueil (soin pastoral coché) et être rapprochée d'autres demandes de la même personne via `person_journeys`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `userId` | String? | Ref vers `users` (demandeur connecté, optionnel) |
| `firstName` / `lastName` | String | Identité du demandeur |
| `email` / `phone` | String? | Coordonnées |
| `subject` | String | Objet de la demande |
| `message` | String (Text) | Message du demandeur |
| `preferredDays` | String? | Jours souhaités |
| `status` | `AppointmentRequestStatus` | `PENDING` \| `VALIDATED` \| `SCHEDULED` \| `CLOSED` \| `REJECTED` (défaut `PENDING`) |
| `assignedToId` | String? | Ref vers `pastoral_profiles` (accompagnant profil pastoral) |
| `assignedMemberId` | String? | Ref vers `users` (accompagnant membre MSDP, `SetNull`) |
| `assignedById` | String? | Ref vers `users`, qui a affecté (`SetNull`) |
| `assignedAt` | DateTime? | Date d'affectation, base de la relance « confiée non planifiée » |
| `qualifiedById` | String? | Ref vers `users`, qui a qualifié |
| `qualifiedAt` | DateTime? | Date de qualification |
| `qualificationNote` | String? | Note de qualification |
| `rejectReason` | String? | Commentaire libre de rejet |
| `rejectReasonCode` | `AppointmentRejectReason`? | Motif qualifié du rejet (liste fixe) |
| `scheduledById` | String? | Ref vers `users`, qui a planifié |
| `scheduledAt` | DateTime? | Date de planification |
| `scheduledFor` | DateTime? | Date du rendez-vous, quel que soit l'accompagnant |
| `outcome` | `AppointmentOutcome`? | Issue du rendez-vous |
| `outcomeAt` | DateTime? | Date de consignation de l'issue |
| `sourceIntegrationRequestId` | String? | Demande d'accueil source (unique ; reprend en sens inverse l'ancienne colonne de `family_integration_requests`) |
| `personJourneyId` | String? | Ref vers `person_journeys` (`SetNull`) — rapprochement des demandes d'une même personne |
| `updatedById` | String? | Ref vers `users`, dernier modificateur |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[churchId, status, createdAt]`, `[assignedMemberId]`, `[personJourneyId]` ; unicité : `[sourceIntegrationRequestId]`

Relations : `agenda_entries` (0..1), `msdp_follow_ups` (suivi issu d'une orientation, 0..1).

#### `agenda_entries`

Entrée de l'agenda pastoral d'un profil pastoral : activité ou rendez-vous. Un rendez-vous planifié par le protocole est rattaché à sa demande (`requestId`, unique).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `recipientId` | String | Ref vers `pastoral_profiles` (profil concerné) |
| `type` | `AgendaEntryType` | `ACTIVITY` \| `APPOINTMENT` |
| `title` | String | Titre |
| `description` | String? (Text) | Description |
| `startsAt` | DateTime | Début |
| `endsAt` | DateTime? | Fin |
| `location` | String? | Lieu |
| `requestId` | String? | Ref vers `appointment_requests` (unique) |
| `createdById` | String | Ref vers `users` |
| `updatedById` | String? | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[churchId, recipientId, startsAt]`, `[churchId, startsAt]` ; unicité : `[requestId]`

#### `msdp_follow_ups`

Suivi d'un nouveau converti par le MSDP (module `care`, spec 052). Né d'une demande d'accueil avec appel au salut ou d'un rendez-vous orienté vers un suivi ; l'identité est recopiée de la source ou portée directement. Les liens vers les sources sont en `SetNull` : archiver ou supprimer la demande d'origine n'emporte pas le suivi.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `requestId` | String? | Ref vers `family_integration_requests` (unique, `SetNull`) |
| `sourceAppointmentId` | String? | Ref vers `appointment_requests` (unique, `SetNull`) — rendez-vous à l'origine |
| `firstName` / `lastName` | String (100) | Identité |
| `phone` | String? (30) | Téléphone |
| `email` | String? (255) | Email |
| `status` | `MsdpStatus` | `SUBMITTED` \| `ASSIGNED` \| `CONTACTED` \| `IN_FORMATION` \| `COMPLETED` \| `ABANDONED` (défaut `SUBMITTED`) |
| `assignedConseillerMsdpId` | String? | Ref vers `users` (conseiller MSDP, `SetNull`) |
| `assignedProfileId` | String? | Ref vers `pastoral_profiles` (`SetNull`) — exclusif avec le conseiller MSDP, vérifié par le service |
| `assignedById` | String? | Ref vers `users`, qui a affecté (`SetNull`) |
| `personJourneyId` | String? | Ref vers `person_journeys` (`SetNull`) |
| `assignedAt` / `contactedAt` / `inFormationAt` / `completedAt` / `abandonedAt` | DateTime? | Horodatages d'étape, pour les indicateurs de délais |
| `notes` | String? (Text) | Notes |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[churchId, status]`, `[assignedConseillerMsdpId]`, `[assignedProfileId]`, `[personJourneyId]` ; unicité : `[requestId]`, `[sourceAppointmentId]`

#### `care_settings`

Délais de relance du module `care` (`/pastoral/suivi/parametres`), une ligne par église.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` (unique) |
| `unassignedDelayDays` | Int | Délai avant alerte aux référents pour une demande reçue non confiée (défaut 7) |
| `unscheduledDelayDays` | Int | Délai avant alerte à l'accompagnant pour une demande confiée non planifiée (défaut 14) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Unicité : `[churchId]`

### Enums suivi pastoral et agenda

#### `PastoralRole`

| Valeur | Description |
|---|---|
| `PASTEUR` | Pasteur |
| `ASSISTANT_PASTEUR` | Assistant pasteur |
| `BERGER` | Berger |

#### `AppointmentRequestStatus`

| Valeur | Description |
|---|---|
| `PENDING` | Demande reçue, en attente de qualification |
| `VALIDATED` | Demande validée (qualifiée) |
| `SCHEDULED` | Rendez-vous planifié |
| `CLOSED` | Terminée, issue consignée (spec 052) |
| `REJECTED` | Rejetée |

#### `AppointmentOutcome`

| Valeur | Description |
|---|---|
| `HELD` | Le rendez-vous a eu lieu, clôturé |
| `REFERRED_TO_FOLLOWUP` | A eu lieu, orienté vers un suivi de nouveau converti |
| `NO_SHOW` | La personne n'est pas venue, clôturé sans suite |

#### `AppointmentRejectReason`

| Valeur | Description |
|---|---|
| `OUT_OF_SCOPE` | Hors du champ pastoral |
| `DUPLICATE` | Doublon |
| `WITHDRAWN` | Demande retirée par la personne |
| `UNREACHABLE` | Personne injoignable |
| `REDIRECTED` | Orientée vers un autre service |
| `OTHER` | Autre motif |

#### `AgendaEntryType`

| Valeur | Description |
|---|---|
| `ACTIVITY` | Activité de l'agenda |
| `APPOINTMENT` | Rendez-vous |

#### `MsdpStatus`

| Valeur | Description |
|---|---|
| `SUBMITTED` | Appel reçu, en attente d'assignation |
| `ASSIGNED` | Conseiller MSDP assigné |
| `CONTACTED` | Premier contact établi |
| `IN_FORMATION` | Intégré à la formation nouveaux convertis (PCNC) |
| `COMPLETED` | Suivi terminé |
| `ABANDONED` | Suivi abandonné |

### Notifications

#### `notifications` — rattachement à un objet (spec 057)

Deux colonnes nullables rattachent une notification in-app à l'objet métier dont elle parle,
pour pouvoir l'effacer avec lui (ADR-0019). Renseignées par les notifications `care` et
`integration` émises à propos d'une demande ou d'un suivi ; vides pour les notifications
antérieures et celles sans objet précis. Index `[entityType, entityId]`.

| Champ | Type | Description |
|---|---|---|
| `entityType` | String? (50) | `AppointmentRequest`, `MsdpFollowUp` ou `FamilyIntegrationRequest` (mêmes valeurs que `audit_logs.entityType`) |
| `entityId` | String? | Identifiant de l'objet |

#### `notification_email_preferences`

Préférence d'envoi d'email d'un utilisateur, par domaine de notification (spec 053, ADR-0016). Clé primaire composite.

| Champ | Type | Description |
|---|---|---|
| `userId` | String | Ref vers `users` (cascade delete) |
| `domain` | String | Clé de domaine déclarée par un manifeste de module (`planning`, `care`…), ou `*` pour l'interrupteur général ; validée par le registre à l'écriture (Zod), pas par un enum |
| `enabled` | Boolean | Emails activés pour ce domaine |
| `updatedAt` | DateTime | Dernière modification |

Clé primaire : `[userId, domain]`

#### `notification_push_preferences`

Préférence de notification native d'un utilisateur, par domaine (spec 068, ADR-0024). Même forme
que `notification_email_preferences` ; `domain = "*"` porte l'interrupteur général. Un domaine
sans ligne est **activé**.

| Champ | Type | Description |
|---|---|---|
| `userId` | String | Ref vers `users` (cascade delete) |
| `domain` | String | Clé de domaine, ou `*` |
| `enabled` | Boolean | Notifications natives activées pour ce domaine |
| `updatedAt` | DateTime | Dernière modification |

Clé primaire : `[userId, domain]`

#### `push_subscriptions`

Abonnement Web Push d'un appareil (spec 068). Un appareil n'appartient qu'à un compte : se
réabonner depuis un autre compte le réattribue. Supprimé à la déconnexion (cookie
`koinonia-push-device`) et quand le service push répond `404`/`410`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant |
| `userId` | String | Ref vers `users` (cascade delete) |
| `endpoint` | Text | Adresse du service push fournie par le navigateur |
| `endpointHash` | Char(64), unique | SHA-256 de `endpoint` (unicité) |
| `p256dh` / `auth` | VarChar(255) | Clés de chiffrement de l'abonnement |
| `label` | VarChar(120)? | Appareil lisible (« iPhone · Safari ») |
| `createdAt` / `lastSuccessAt` | DateTime | Création, dernier envoi réussi |

#### `notifications.pushedAt` (spec 068)

Livraison native : posé quand un passage prend la notification en charge (envoyée ou écartée par
préférence) ; `null` = encore à traiter. Mis à `createdAt` pour l'historique à la migration. Index
`[pushedAt, createdAt]` pour le rattrapage cron.

### Plateforme

#### `system_messages` — messages système (spec 071)

Message de l'administration, affiché en bandeau pendant sa période et notifié à son début.
`churchId` nul : message pour toute l'instance (Super Admin).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant |
| `churchId` | String? | Ref vers `churches` (cascade delete) ; nul = instance |
| `title` / `body` | VarChar(120) / Text | Titre et texte |
| `linkUrl` / `linkLabel` | VarChar(500)? / VarChar(60)? | Lien facultatif (https ou chemin de Koinonia) |
| `severity` | Enum `SystemMessageSeverity` | `INFO`, `IMPORTANT`, `URGENT` |
| `audience` | Json | `{ roles, ministryIds, departmentIds, headsOnly }`, validé par Zod |
| `startsAt` / `endsAt` | DateTime | Période |
| `notifiedAt` | DateTime? | Pris de façon atomique au début de la période (un seul envoi) |
| `recipientCount` | Int? | Comptes notifiés |
| `withdrawnAt` | DateTime? | Retrait |
| `createdById` / `updatedById` | String? | Ref vers `users` (set null) |

#### `system_message_receipts` — vu / fermé (spec 071)

Une ligne par compte et par message (clé `[messageId, userId]`) : `seenAt`, `dismissedAt`.
Masque le bandeau sur tous les appareils et alimente les statistiques globales.

#### `app_icon_variants` — icône de l'application (spec 069)

Variantes préparées de l'icône déposée par un Super Admin, une ligne par variante (`icon-192`,
`icon-512`, `icon-maskable-512`, `apple-touch-180`, `favicon-48`, `badge-96`). Donnée de
plateforme, **sans `churchId`** : une icône pour toute l'instance. Aucune ligne = icône livrée
dans `public/brand/`. Le fichier déposé n'est pas conservé.

| Champ | Type | Description |
|---|---|---|
| `variant` | VarChar(40), PK | Nom de la variante |
| `data` | MediumBlob | PNG préparé |
| `version` | VarChar(32) | Version du jeu (`?v=`), partagée par toutes les lignes |
| `background` | Char(7)? | Couleur de fond des coins (#rrggbb) |
| `updatedById` | String? | Ref vers `users` (set null) |
| `updatedAt` | DateTime | Dernière modification |

#### `shuttle_entries` — registre de la navette (spec 073)

Une ligne par mouvement : montant **signé** (`amount`, Decimal(10,2) : + entrée, − sortie).
`kind` : `OPENING_BALANCE` (un seul par église, peut être négatif), `FUNDING` (abondement, avec
`paymentMethod`), `DEPOSIT_RETURN` (caution restituée, `returnOfId` unique vers la caution),
`VENDOR_REFUND`, `EXPENSE` (avec `category` : `FUEL`, `MILEAGE`, `RENTAL`, `DEPOSIT`,
`TOLL_PARKING`, `CLEANING`, `DAMAGE_FINE`, `INSURANCE`, `OTHER`). Champs : `date` (Date), `label`,
`vendor`, `liters`, `kilometers`, `personalAdvance`, `rentalId`, `depositRetainedAt`/`Note`,
justificatif (`receiptKey`, stockage `shuttle/<churchId>/…`, `receiptName`, `receiptMime`,
`receiptSize`), signalement (`flagNote`, `flaggedAt`, `flaggedById`), liens comptables
`reimbursementRequestId` et `sourceRequestId` (uniques, vers `financial_requests`, set null),
auteurs et suppression logique (`deletedAt`, `deletedById`). Le solde et le solde courant sont
calculés à la lecture ; les avances de budget versées au département Navette n'y sont pas
recopiées, elles sont lues dans `financial_payments`.

#### `treasury_*` — trésorerie de l'église (spec 076)

- `treasury_accounts` : comptes de trésorerie (`name` unique par église, `kind` `CASH` | `ONLINE` |
  `OTHER`, `openingBalance` Decimal(12,2), `openingDate` Date, `archivedAt`, `sortOrder`). Soldes
  jamais stockés.
- `treasury_categories` : catégories par église et par sens (`direction` `IN` | `OUT`, `name`
  unique par sens, `active`, `sortOrder`), `system` facultatif et unique par église
  (`SPECIAL_OFFERING`, `DEPOSIT`, `EXPENSE_REPORTS`, `SHUTTLE`) ; créées par défaut à la première
  ouverture. `treasury_purposes` : objets des offrandes spéciales.
- `treasury_entries` : registre ; montant **positif** (`amount` Decimal(12,2)) et sens
  (`direction`), `kind` `STANDARD` | `TRANSFER` (deux jambes, même `transferGroupId`) | `DEPOSIT`
  (remise, `depositRef`), `accountId`, `categoryId` (null pour un transfert), `purposeId`,
  `method` (`CASH`, `CHEQUE`, `TRANSFER`, `CARD`, `ONLINE`, `WERO`, `OTHER`), `date` (Date),
  `label`, `thirdParty`, `collectionId`, justificatif (`receiptKey` sous `treasury/<churchId>/…`),
  auteurs et suppression logique (`deletedAt`).
- `treasury_collections` : collecte d'un culte (`eventId` facultatif, set null ; `counter1`,
  `counter2`). `treasury_cheques` : chèques collectés (`entryId`, `number`, `amount`, `count` > 1
  pour un lot) ; `depositEntryId` nul = encore en caisse.
- `treasury_closures` : mois clôturés (PK `churchId` + `month` « AAAA-MM ») ; rouvrir supprime la
  ligne, le motif est dans `audit_logs`.
- `treasury_budgets` : budget par église, année, catégorie et mois (unique).
- Références de reprise (ADR-0027) : `financial_payments.treasuryAccountId` et
  `shuttle_entries.treasuryAccountId` (set null).

#### `shuttle_rentals` — locations de véhicule de la navette (spec 073)

`vendor`, `vehicle`, `startDate`, `endDate` (Date), `createdById` ; regroupe des lignes du
registre (`shuttle_entries.rentalId`, set null).

#### `shuttle_settings` — réglages de la navette (spec 073)

Une ligne par église (`churchId` PK) : `lowBalanceThreshold` (null = pas d'alerte),
`updatedById`. Sert aussi de verrou pour l'unicité du solde de départ.

#### Billetterie (spec 074) — `ticketing_*`

Montants en `Decimal(10,2)`. Toutes les tables portent `eventId` (cascade), l'événement porte
`churchId`. Aucun jeton n'est stocké : seulement leur empreinte SHA-256 (`Char(64)`, unique), le
jeton étant dérivé à la demande d'un sel (`tokenSalt`) et d'un secret serveur.

- **`ticketing_events`** : `slug` (unique par église), titre, description, lieu, `posterKey`,
  `startsAt`/`endsAt`, `registrationDeadline`, `capacity` (jauge, équipe comprise), `seatsOpen`,
  `status` (`DRAFT`, `OPEN`, `CLOSED`, `ARCHIVED` ; « complet » est calculé), `paymentMethods`
  (JSON : Wero, Revolut, PayPal, IBAN propre à l'événement, espèces, chèque), `optionPaymentDeadline`,
  `reminderDaysBefore`, `allowOnsitePayment`, `allowUnaccompaniedMinors`, `allowWalkIns`,
  `entryRefundable`/`entryRefundDeadline`, `questions` (JSON), `referencePrefix` et
  `nextReference` (compteur, verrou de l'inscription), `retentionDays`, `capacityAlertLevel` et
  `seatsAlertSent` (alertes envoyées une fois), `closedAt`, `purgedAt`, `createdById`.
- **`ticketing_tariffs`** : un prix par tranche d'âge (`ADULT`, `TEEN`, `CHILD`, `INFANT`).
- **`ticketing_options`** : `type` (`CHOICE`, `QUANTITY`, `CHECKBOX`), `scope` (`PARTICIPANT`,
  `BOOKING`), `price`, `stock`, `pickup` (à retirer sur place), `namedPrep` (étiquettes),
  `refundable`/`refundDeadline`, `active`, `choiceGroup` (groupe au choix unique : une seule de
  ses options par participant ou par réservation, options de même portée), `required` (spec 101 :
  choix exigé dès que l'option est proposée ; commun à tout un groupe) et `dependsOn` (JSON, liste
  d'identifiants d'options de même portée hors du groupe : proposée seulement si l'une est choisie
  par le même porteur ; `null` = toujours proposée). **`ticketing_variants`** : plats du menu, composés par
  la restauration (`description`, `allergens`, `stock`, `prepared`, `closed`).
- **`ticketing_bookings`** : `reference` (unique par événement), contact, `userId` (compte dont
  l'email correspond, set null), responsable légal d'un mineur non accompagné, `answers`,
  `source` (`ONLINE`, `ONSITE`), `manageTokenHash`, `scanTokenHash`, `status`, horodatages de
  relance (`reminderSentAt`, `dayBeforeSentAt`).
- **`ticketing_participants`** : nom, tranche d'âge, `ticketTokenHash`, `status`, prix d'entrée
  figé et son état (`entryStatus`). **`ticketing_items`** : option choisie (par participant ou
  par réservation), prix figé, `status` (`FREE`, `DUE`, `DECLARED`, `PAID`, `REFUND_DUE`,
  `REFUNDED`, `RELEASED`, `CANCELLED`), `cancelledAt`, remise (`deliveredQty`, `deliveredAt`),
  versions d'étiquette (`labelVersion`, `labelPrintedVersion`).
- **`ticketing_payments`** : `kind` (`DECLARATION`, `RECEIPT`, `REFUND`), `status`, `method`,
  `amount`, `chargeRefs` (éléments couverts), `reason`, `opId` (unique, opération hors ligne).
- **`ticketing_event_roles`** : (`eventId`, `userId`, `role`) unique — `ORGANIZER`, `TREASURER`,
  `RECEPTION`, `CATERING`, `OBSERVER`.
- **`ticketing_posts`**, **`ticketing_assignments`** : équipe propre à l'événement (compte ou
  `guestName`, créneau, `badgeTokenHash`).
- **`ticketing_passages`** : identifiant généré par l'appareil (idempotence), `subject`
  (`PARTICIPANT`, `STAFF`, `MANUAL`), `direction`, `delta`, `reason`, `deviceId`, `scannedAt`
  (horloge corrigée), `receivedAt`, `anomaly`. Les présences sont calculées à partir de cette
  table, jamais stockées. **`ticketing_onsite_sales`** : ventes sur place de la restauration.

- **Sites d'événement (spec 084)** : **`ticketing_sites`** (un par événement : `slug` unique = sous-domaine,
  `draft` et `published` en JSON validés par `siteDocumentSchema`, `afterCloseDays`) ;
  **`ticketing_site_assets`** (images vérifiées, converties en WebP, sans métadonnées : `key` = plus grande variante, `pending` tant que l'image n'est pas confirmée (purgée après 1 h par la tâche billetterie) ; `name` (120), `alt` texte alternatif (200, obligatoire à tout nouveau dépôt, vide pour les anciennes images), `variants` JSON `[{ w, key, bytes }]` : largeurs 640, 1280 et 2400 px sans agrandissement ; un SVG est rastérisé, jamais stocké) ;
  **`ticketing_site_domains`** (un domaine dédié par site : `host` unique, `proofToken`, `status` `PENDING`,
  `VERIFIED`, `APPROVED`, `SUSPENDED`, `lastCheckedAt`, `lastError`, `approvedById`) ;
  **`ticketing_site_settings`** (une ligne par église : activation des sites). Rôle d'événement
  supplémentaire : `COMMUNICATION`.

Purge après `closedAt + retentionDays` : noms, contacts, réponses et motifs anonymisés, compteurs
et montants gardés.

#### `church_logos` — logo de l'église dans l'interface (spec 072)

Logo déposé par l'Admin de l'église (`church:settings`), une ligne par fond (clé
`[churchId, variant]`, `light` principal, `dark` facultatif qui retombe sur `light`). Sans ligne
`light`, la coquille affiche les plumes ICC. Le fichier déposé n'est pas conservé.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String, PK | Ref vers `churches` (cascade) |
| `variant` | VarChar(10), PK | `light` ou `dark` |
| `data` | MediumBlob | PNG préparé (600 × 200 au plus) |
| `version` | VarChar(32) | Version (`?v=`), changée à chaque dépôt |
| `updatedById` | String? | Ref vers `users` (set null) |
| `updatedAt` | DateTime | Dernière modification |

#### `cron_task_runs` — planificateur des tâches planifiées (ADR-0021)

Une ligne par tâche déclarée dans `POST /api/cron`, créée à son premier passage. Donnée de
plateforme, **sans `churchId`** : les tâches parcourent elles-mêmes les églises.

| Champ | Type | Description |
|---|---|---|
| `key` | String (PK) | Identifiant de la tâche (`reminders`, `planning-digest`, `availability`…) |
| `lastStartedAt` | DateTime? | Début du dernier passage ; décide si la tâche est due et sert de jeton de concurrence |
| `lastFinishedAt` | DateTime? | Fin du dernier passage |
| `lastDurationMs` | Int? | Durée du dernier passage |
| `lastError` | Text? | Message de la dernière erreur, `null` après un passage réussi |
| `lockedUntil` | DateTime? | Verrou : aucun autre appel ne relance la tâche avant cette date |

### Module Intégration

#### `family_integration_requests`

Demande d'intégration dans une famille d'impact, issue du formulaire public d'accueil. Une suggestion de famille est calculée depuis l'adresse (point dans un polygone, référentiel externe `familles.iccrennes.fr`), puis une famille et un berger sont affectés. La spec 051 ajoute le motif qualifié d'abandon, le consentement au contact et la mémoire de l'état d'attente pour les relances (`waitingFrom` ne vaut que `SUBMITTED` ou `CONTACTED`). La demande de rendez-vous pastoral vit désormais dans le module `care`. Archivage doux à 12 mois (`archivedAt`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `firstName` / `lastName` | String (100) | Identité |
| `email` | String? (255) | Email |
| `phone` | String? (30) | Téléphone |
| `address` | String? (500) | Adresse |
| `city` | String? (100) | Ville |
| `lat` / `lng` | Float? | Coordonnées géographiques |
| `ageRange` | `FamilyAgeRange` | `YOUTH` \| `YOUNG_ADULT` \| `ADULT` \| `SENIOR` |
| `churchStatus` | `FamilyChurchStatus` | `VISITOR` \| `REGULAR` \| `ENGAGED` (défaut `VISITOR`) |
| `memberId` | String? | Ref vers `members` (`SetNull`) — membre existant lié |
| `salvationCall` | Boolean | Appel au salut coché sur le formulaire (défaut `false`) |
| `eventId` | String? | Ref vers `events` (`SetNull`) — culte lié, pour corrélation avec les comptes rendus |
| `pastoralCareRequested` | Boolean | Soin pastoral demandé (défaut `false`) |
| `suggestedFamilyId` / `suggestedFamilyName` | Int? / String? (100) | Famille suggérée automatiquement |
| `assignedFamilyId` / `assignedFamilyName` | Int? / String? (100) | Famille confirmée |
| `assignedBergerId` | String? | Ref vers `users` (`SetNull`) — berger assigné, notifié à l'affectation |
| `status` | `FamilyIntegrationStatus` | Statut du workflow (défaut `SUBMITTED`) |
| `submittedAt` | DateTime | Date de soumission (défaut maintenant) |
| `assignedAt` / `contactedAt` / `whatsappAddedAt` / `integratedAt` / `abandonedAt` | DateTime? | Horodatages d'étape |
| `abandonReason` | String? (500) | Commentaire libre d'abandon |
| `abandonReasonCode` | `IntegrationAbandonReason`? | Motif qualifié (obligatoire à l'abandon depuis la spec 051 ; `null` pour les abandons antérieurs) |
| `contactConsent` | `IntegrationContactConsent` | `NOW` \| `LATER` (défaut `NOW`) |
| `waitingFrom` | `FamilyIntegrationStatus`? | Statut d'origine de l'état d'attente |
| `waitingSince` | DateTime? | Début de l'attente, fonde l'échéance de relance |
| `lastRelanceAt` | DateTime? | Dernière relance |
| `notes` | String? (Text) | Notes internes de l'équipe intégration |
| `archivedAt` | DateTime? | Archivage doux |
| `dataConsentAt` | DateTime? | Date du consentement explicite à la collecte (spec 094) ; nul pour les demandes antérieures |
| `intention` | `IntegrationContactIntention`? | Intention déclarée ; nul = comportement historique (spec 094) |
| `accompaniedAt` | DateTime? | Fin d'accompagnement (statut `ACCOMPANIED`) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[churchId, status]`, `[churchId, assignedFamilyId]`, `[churchId, submittedAt]`, `[assignedBergerId]`, `[memberId]`, `[eventId]`

Relations : `msdp_follow_ups` (0..1), `person_journeys` (0..1, dossier de parcours créé à la soumission ou manuellement).

#### `family_leader_assignments`

Rattachement d'un utilisateur comme berger ou co-berger d'une famille d'impact (identifiée par son ID dans le référentiel externe `familles.iccrennes.fr`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `userId` | String | Ref vers `users` (cascade delete) |
| `familyId` | Int | ID de la famille dans le référentiel externe |
| `familyName` | String (100) | Nom de la famille |
| `role` | `FamilyLeaderRole` | `BERGER` \| `CO_BERGER` |
| `createdAt` | DateTime | Horodatage de création |

Index : `[churchId, familyId]` ; unicité : `[churchId, userId, familyId]`

#### `integration_settings`

Délais de relance du module intégration (spec 051, `/personnes/integration/parametres`), une ligne par église.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` (unique) |
| `recontactDelayDays` | Int | Attente de recontact, en jours (défaut 60) |
| `missionDelayDays` | Int | Attente de décision du département mission, en jours (défaut 30) |
| `privacyNotice` | String? (Text) | Information sur les données du formulaire public (texte simple, 4000 car. max) ; nul = texte par défaut (spec 094) |
| `intentionChoiceEnabled` | Boolean | Propose le choix de l'intention sur le formulaire public (défaut faux, spec 094) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Unicité : `[churchId]`

#### `person_journeys`

Dossier de suivi d'une personne (« Suivi des arrivants »). Depuis la spec 102, ses jalons sont paramétrés par l'église (`journey_milestones`) et ses coches vivent dans `journey_progress` ; les colonnes de jalons ci-dessous ne sont plus écrites (reprises par la migration, supprimées à une version ultérieure). Créé automatiquement à la soumission d'une demande d'accueil ou manuellement (`createdById` nul si automatique). Sert aussi, depuis la spec 052, à rapprocher les demandes de rendez-vous et les suivis MSDP d'une même personne.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `firstName` / `lastName` | String (100) | Identité |
| `phone` | String? (30) | Téléphone |
| `email` | String? (255) | Email |
| `sourceRequestId` | String? | Ref vers `family_integration_requests` (unique, `SetNull`) |
| `integratedInFamily` | Boolean | Jalon 1 : intégré dans une famille d'impact (défaut `false`) |
| `familyIntegratedAt` | DateTime? | Date du jalon 1 |
| `pcnc001At`, `pcnc101At`, `pcnc201At`, `rttAt` | DateTime? | Formations suivies (spec 100) : PCNC 001 « Bienvenue dans le royaume », 101, 201, RTT |
| `assiduous` / `assiduousAt` | Boolean / DateTime? | « Assidu » : observation, sans pointage (spec 100) |
| `isStar` | Boolean | Jalon 3 : serviteur actif (défaut `false`) |
| `starSince` | DateTime? | Date du jalon 3 |
| `inDiscipleship` | Boolean | Jalon 4 : suivi de discipolat (défaut `false`) |
| `discipleshipSince` | DateTime? | Date du jalon 4 |
| `notes` | String? (Text) | Notes |
| `createdById` | String? | Ref vers `users` (`SetNull`) — auteur, nul si création automatique |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[churchId, createdAt]`, `[churchId, integratedInFamily]`, `[churchId, isStar]`, `[churchId, inDiscipleship]` ; unicité : `[sourceRequestId]`

Relations : `appointment_requests`, `msdp_follow_ups`, `journey_progress`.

#### `journey_milestones` (spec 102)

Jalon du suivi des arrivants, paramétré par église (jeu par défaut créé par la migration puis à la première lecture : Famille, Formation, Assiduité, Service, Discipolat).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant |
| `churchId` | String | Ref vers `churches` (`Cascade`) |
| `label` | String (80) | Libellé |
| `description` | String? (300) | Aide affichée |
| `position` | Int | Ordre d'affichage |
| `editors` | Json | Équipes qui cochent : `INTEGRATION`, `FORMATION`, `MSDP`, `REFERENT` (`integration:manage` coche toujours) |
| `minSteps` | Int? | Seuil d'un jalon à étapes ; nul = toutes les étapes actives |
| `archivedAt` | DateTime? | Archivé (un jalon déjà coché n'est jamais supprimé) |

#### `journey_milestone_steps` (spec 102)

Étape d'un jalon (ex. PCNC 001, 101, 201, RTT) : `milestoneId` (`Cascade`), `label` (80), `description` (300)?, `position`, `archivedAt`.

#### `journey_progress` (spec 102)

Coche d'un dossier : `journeyId` (`Cascade`), `milestoneId`, `stepId`? (nul pour un jalon simple), `key` (= `stepId` ou `milestoneId`), `reachedAt`, `byId`? (auteur, identifiant seul). Unicité `[journeyId, key]`. L'état d'un jalon (non commencé, en cours, atteint) est calculé à la lecture.

### Enums intégration

#### `FamilyIntegrationStatus`

| Valeur | Description |
|---|---|
| `SUBMITTED` | Demande soumise |
| `WAITING_RECONTACT` | En attente : la personne souhaite être recontactée plus tard (spec 051) |
| `WAITING_MISSION` | En attente : adresse hors zone, décision du département mission (spec 051) |
| `ASSIGNED` | Famille affectée (automatiquement ou manuellement) |
| `CONTACTED` | Le berger a pris contact |
| `WHATSAPP_ADDED` | Ajouté au groupe WhatsApp |
| `INTEGRATED` | Intégration terminée (clôturé) |
| `ABANDONED` | Abandonné |
| `ACCOMPANIED` | Accompagnement terminé (spec 094, intentions sans famille ; jamais relancé, compté à part) |

#### `IntegrationContactIntention`

`DISCOVER` (découvrir l'église), `ACCOMPANY` (être accompagné·e), `JOIN_FAMILY` (rejoindre une Famille). Renseignée seulement si l'église a activé le choix ; `DISCOVER`/`ACCOMPANY` = ni adresse, ni géocodage, ni famille suggérée.

#### `IntegrationAbandonReason`

| Valeur | Description |
|---|---|
| `UNKNOWN_NUMBER` | Numéro inconnu ou erroné |
| `UNREACHABLE` | Injoignable après relances |
| `NO_LONGER_INTERESTED` | Ne souhaite plus être contacté·e |
| `OTHER_CHURCH` | A rejoint une autre église |
| `MOVED` | A déménagé |
| `DUPLICATE` | Doublon |
| `OTHER` | Autre (précisé en commentaire) |

#### `IntegrationContactConsent`

| Valeur | Description |
|---|---|
| `NOW` | La personne accepte d'être contactée maintenant |
| `LATER` | La personne souhaite être recontactée plus tard |

#### `FamilyAgeRange`

| Valeur | Description |
|---|---|
| `YOUTH` | Moins de 18 ans (famille d'impact jeunes) |
| `YOUNG_ADULT` | 18 à 30 ans |
| `ADULT` | 30 à 60 ans |
| `SENIOR` | 60 ans et plus |

#### `FamilyChurchStatus`

| Valeur | Description |
|---|---|
| `VISITOR` | Visiteur |
| `REGULAR` | Membre régulier |
| `ENGAGED` | Membre engagé |

#### `FamilyLeaderRole`

| Valeur | Description |
|---|---|
| `BERGER` | Berger de la famille |
| `CO_BERGER` | Co-berger de la famille |

### Module Comptabilité

#### `financial_series`

Série de demandes financières récurrentes (toutes les N semaines ou N mois) : à chaque échéance, une demande `financial_requests` est générée à partir de la série. Une série peut être active, en pause ou annulée.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `departmentId` | String | Ref vers `departments` |
| `submittedById` | String | Ref vers `users` (demandeur) |
| `type` | `FinancialRequestType` | `EXPENSE_REPORT` \| `BUDGET_ADVANCE` |
| `label` | String (VarChar 200) | Libellé |
| `description` | String? (Text) | Description (optionnel) |
| `amount` | Decimal(10,2) | Montant de chaque occurrence |
| `recurrenceEvery` | Int | Intervalle de récurrence (en `recurrenceUnit`) |
| `recurrenceUnit` | `RecurrenceUnit` | `WEEK` \| `MONTH` |
| `status` | `SeriesStatus` | `ACTIVE` (défaut) \| `PAUSED` \| `CANCELLED` |
| `nextOccurrenceDate` | DateTime | Date de la prochaine occurrence à générer |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Relations : `requests` (demandes générées)

Index : `[churchId, status]`, `[nextOccurrenceDate, status]`

#### `financial_requests`

Demande financière : note de frais (dépense déjà effectuée) ou avance de budget (dépense à venir), soumise par un demandeur et traitée par la comptabilité. Une demande sans département est une note de frais personnelle ; elle peut appartenir à une série (`seriesId`) ou corriger une demande rejetée (`correctionOfId`).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `departmentId` | String? | Ref vers `departments` ; null = note de frais personnelle (sans département) |
| `submittedById` | String | Ref vers `users` (demandeur) |
| `seriesId` | String? | Ref vers `financial_series` ; null si demande one-shot |
| `occurrenceNumber` | Int? | Rang dans la série |
| `correctionOfId` | String? | Ref vers `financial_requests` : demande rejetée que celle-ci corrige |
| `type` | `FinancialRequestType` | `EXPENSE_REPORT` \| `BUDGET_ADVANCE` |
| `label` | String (VarChar 200) | Libellé |
| `description` | String? (Text) | Description (optionnel) |
| `amount` | Decimal(10,2) | Montant demandé |
| `status` | `FinancialRequestStatus` | `SUBMITTED` (défaut) \| `PROCESSING` \| `APPROVED` \| `REJECTED` \| `CANCELLED` |
| `priority` | `FinancialPriority?` | `URGENT` \| `NORMAL` (renseignée par la comptabilité) |
| `priorityNote` | String? (VarChar 500) | Précision sur la priorité |
| `rejectionReason` | String? (Text) | Motif de rejet (obligatoire en cas de rejet) |
| `processedById` | String? | Ref vers `users` (comptable ayant traité) |
| `processedAt` | DateTime? | Date de traitement |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Relations : `corrections`, `attachments`, `payments`, `justification`, `overageOf`

Champs ajoutés par la spec 089 : `archivedAt` (DateTime?) et `archivedById` (String?, sans relation) : archivage à la main par la compta. Une demande close (validée, tout remis, justificatifs soldés ou jamais attendus, aucune pièce demandée) est archivée d'office sans champ ; une demande qui attend une action de la compta reste dans la file même archivée (`isRequestArchived`, `@/modules/accounting`).

Champs ajoutés par la spec 078 : `justificationId` (String?, ref vers `financial_justifications` : justificatifs attendus après la remise) et `overageOfJustificationId` (String?, ref vers `financial_justifications` : note de frais qui complète un dépassement).

Index : `[churchId, status]`, `[churchId, departmentId, status]`, `[submittedById]`, `[seriesId]`

#### `financial_attachments`

Pièce jointe (justificatif) stockée sur S3, déposée par un utilisateur, éventuellement avant son rattachement à une demande. L'église de dépôt (`churchId`) fait autorité pour toute décision d'accès : elle ne dépend jamais du rattachement à une demande, que l'appelant peut lui-même provoquer (spec 025).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `requestId` | String? | Ref vers `financial_requests` (cascade delete) ; null tant que non rattachée |
| `justificationId` | String? | Ref vers `financial_justifications` (cascade delete) : facture déposée après la remise (spec 078) |
| `uploadedById` | String? | Ref vers `users` |
| `churchId` | String | Ref vers `churches` (église de dépôt) |
| `s3Key` | String (VarChar 512) | Clé de l'objet S3 |
| `filename` | String (VarChar 255) | Nom du fichier |
| `mimeType` | String (VarChar 100) | Type MIME |
| `size` | Int | Taille en octets |
| `uploadedAt` | DateTime | Date de dépôt |

Index : `[requestId]`, `[churchId]`

#### `financial_payments`

Échéance du plan de paiement d'une demande validée : montant et date prévus, puis remise effective confirmée par le comptable (le montant remis peut être inférieur au montant prévu).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `requestId` | String | Ref vers `financial_requests` (cascade delete) |
| `amount` | Decimal(10,2) | Montant prévu |
| `scheduledDate` | DateTime | Date prévue |
| `releasedAt` | DateTime? | Date de remise ; null = pas encore versé |
| `releasedAmount` | Decimal(10,2)? | Montant effectivement remis (peut être inférieur à `amount`) |
| `releasedById` | String? | Ref vers `users` (comptable ayant confirmé la remise) |
| `note` | String? (VarChar 500) | Note |
| `createdAt` | DateTime | Date de création |

Index : `[requestId]`

#### `financial_justifications`

Justificatifs attendus après la remise des fonds (spec 078) : ouverte à la confirmation de la dernière tranche d'une avance ou d'une note de frais sans pièce ; une avance récurrente en ouvre une par mois (`seriesId` + `period`). Relancée par la tâche cron `accounting-justifications`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `seriesId` / `period` | String? / Char(7)? | Série et mois « AAAA-MM » d'une avance récurrente |
| `status` | `FinancialJustificationStatus` | `AWAITING` (défaut) \| `SUBMITTED` \| `RETURN_DUE` \| `SETTLED` |
| `releasedAmount` | Decimal(10,2) | Versé couvert (cumul des demandes rattachées) |
| `releasedMonth` | Char(7) | Mois du dernier versement |
| `spentAmount` | Decimal(10,2)? | Dépensé déclaré, ou montant retenu d'une dispense |
| `dueAt` / `nextReminderAt` / `reminderCount` | DateTime / DateTime / Int | Échéance, prochaine relance, nombre de relances |
| `submittedAt`, `rejectionReason`, `waiverReason` | | Dépôt, motif de renvoi, motif de dispense |
| `decidedById` / `decidedAt` | String? / DateTime? | Décision de la compta |
| `returnedAmount` / `returnedAt` / `returnedById` | | Restitution du reliquat |
| `returnTreasuryAccountId` | String? | « Rendu sur » : compte de trésorerie, null = compte commun (lu par la trésorerie, ADR-0027) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Relations : `requests`, `overages`, `attachments`, `returnTreasuryAccount`

#### `financial_justification_settings`

Délais de relance par église (`churchId` clé primaire) : `firstReminderDays` (défaut 7) et `reminderIntervalDays` (défaut 7).

### Enums comptabilité

#### `FinancialRequestType`

| Valeur | Description |
|---|---|
| `EXPENSE_REPORT` | Note de frais : dépense déjà effectuée |
| `BUDGET_ADVANCE` | Avance de budget : dépense à venir |

#### `FinancialRequestStatus`

| Valeur | Description |
|---|---|
| `SUBMITTED` | Soumise, en attente de traitement (défaut) |
| `PROCESSING` | En cours de traitement par la comptabilité |
| `APPROVED` | Validée, plan de paiement défini |
| `REJECTED` | Rejetée (motif obligatoire) |
| `CANCELLED` | Annulée par le demandeur (seulement si `SUBMITTED`) |

#### `FinancialPriority`

| Valeur | Description |
|---|---|
| `URGENT` | Délai de traitement engagé par la comptabilité |
| `NORMAL` | Traitée dans les meilleurs délais |

#### `RecurrenceUnit`

| Valeur | Description |
|---|---|
| `WEEK` | Récurrence en semaines |
| `MONTH` | Récurrence en mois |

#### `SeriesStatus`

| Valeur | Description |
|---|---|
| `ACTIVE` | Série active (défaut) |
| `PAUSED` | Série en pause |
| `CANCELLED` | Série annulée |

### Module Salles

#### `rooms`

Salle d'une église, réservable. Elle peut être partagée avec d'autres églises via `room_accesses`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `name` | String | Nom de la salle |
| `churchId` | String | Ref vers `churches` (église propriétaire) |
| `capacity` | Int? | Capacité d'accueil (optionnel) |
| `location` | String? | Emplacement (optionnel) |
| `isActive` | Boolean | Salle active (défaut `true`) |
| `createdAt` | DateTime | Date de création |

Relations : `sharedWith` (`room_accesses`), `reservations`

Index : `[churchId]`

#### `room_accesses`

Partage d'une salle avec une autre église que sa propriétaire, autorisée à la réserver.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `roomId` | String | Ref vers `rooms` (cascade delete) |
| `churchId` | String | Ref vers `churches` : église autorisée (autre que la propriétaire) |

Unicité : `[roomId, churchId]`

#### `room_reservations`

Réservation d'une salle sur un créneau, par une église, éventuellement liée à un événement. Peut être récurrente (`recurrenceRule`, utilisée seulement si la réservation n'est pas liée à un événement lui-même récurrent) ; les occurrences d'une série partagent un `seriesId`.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `roomId` | String | Ref vers `rooms` |
| `churchId` | String | Ref vers `churches` (église qui réserve) |
| `eventId` | String? | Ref vers `events` (optionnel) |
| `title` | String | Titre |
| `startAt` | DateTime | Début |
| `endAt` | DateTime | Fin |
| `status` | `RoomReservationStatus` | `CONFIRMED` (défaut) \| `CANCELLED` |
| `recurrenceRule` | String? | `"weekly"` \| `"biweekly"` \| `"monthly"` |
| `seriesId` | String? | Identifiant de la série de récurrence |
| `isRecurrenceParent` | Boolean | Première occurrence de la série (défaut `false`) |
| `createdById` | String | Ref vers `users` |
| `createdAt` | DateTime | Date de création |
| `cancelledAt` | DateTime? | Date d'annulation |
| `cancelledById` | String? | Ref vers `users` (auteur de l'annulation) |

Relations : `checklist` (une seule, optionnelle)

Index : `[roomId, startAt, endAt]`, `[churchId, startAt]`, `[seriesId]`

#### `room_checklists`

Fiche d'ouverture et de fermeture d'une réservation (une par réservation) : remise des clés, état de la salle à l'ouverture, déclaration de fermeture par l'utilisateur, puis validation (ou signalement d'incident) par un responsable.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `reservationId` | String | Ref vers `room_reservations` (cascade delete), unique |
| `status` | `RoomChecklistStatus` | `PENDING` (défaut) \| `OPENED` \| `CLOSED_DECLARED` \| `VALIDATED` \| `ISSUE_REPORTED` |
| `openedById` | String? | Ref vers `users` (ouverture) |
| `openedAt` | DateTime? | Date d'ouverture |
| `keyReceivedFromId` | String? | Ref vers `users` : personne ayant remis la clé |
| `keyReceivedFromName` | String? | Nom de la personne ayant remis la clé (texte libre) |
| `openingNotes` | String? (Text) | Notes d'ouverture |
| `closedById` | String? | Ref vers `users` (fermeture) |
| `closedAt` | DateTime? | Date de fermeture |
| `closedProperly` | Boolean? | Fermeture correcte (déclarée) |
| `cleaned` | Boolean? | Salle nettoyée (déclaré) |
| `equipmentOk` | Boolean? | Équipement en bon état (déclaré) |
| `equipmentNotes` | String? (Text) | Notes sur l'équipement |
| `keyReturnedToId` | String? | Ref vers `users` : personne à qui la clé est rendue |
| `keyReturnedToName` | String? | Nom de la personne à qui la clé est rendue (texte libre) |
| `closingNotes` | String? (Text) | Notes de fermeture |
| `validatedById` | String? | Ref vers `users` (validation) |
| `validatedAt` | DateTime? | Date de validation |
| `validatedClosedProperly` | Boolean? | Fermeture correcte (constat du validateur) |
| `validatedCleaned` | Boolean? | Salle nettoyée (constat du validateur) |
| `validatedEquipmentOk` | Boolean? | Équipement en bon état (constat du validateur) |
| `incidentNotes` | String? (Text) | Notes d'incident |
| `closedWithoutDeclaration` | Boolean | Fermée sans déclaration de l'utilisateur (défaut `false`) |

Unicité : `[reservationId]`

### Enums salles

#### `RoomReservationStatus`

| Valeur | Description |
|---|---|
| `CONFIRMED` | Réservation confirmée (défaut) |
| `CANCELLED` | Réservation annulée |

#### `RoomChecklistStatus`

| Valeur | Description |
|---|---|
| `PENDING` | Fiche créée, salle pas encore ouverte (défaut) |
| `OPENED` | Salle ouverte |
| `CLOSED_DECLARED` | Fermeture déclarée par l'utilisateur, en attente de validation |
| `VALIDATED` | Fermeture validée |
| `ISSUE_REPORTED` | Incident signalé |

### Module Emploi

#### `job_offers`

Offre d'emploi, de stage ou d'alternance publiée par un membre. Une relance « toujours d'actualité ? » peut être envoyée à l'auteur (spec 034).

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `title` | String (VarChar 200) | Titre |
| `type` | `JobOfferType` | `EMPLOI` \| `STAGE` \| `ALTERNANCE` |
| `company` | String (VarChar 150) | Entreprise |
| `location` | String? (VarChar 150) | Lieu |
| `description` | String (Text) | Description |
| `duration` | String? (VarChar 100) | Durée |
| `deadline` | DateTime? | Date limite de candidature |
| `contactEmail` | String? (VarChar 150) | Email de contact |
| `contactUrl` | String? (VarChar 500) | Lien de contact |
| `status` | `JobOfferStatus` | `PUBLISHED` (défaut) \| `ARCHIVED` |
| `authorId` | String | Ref vers `users` |
| `renewalRequestedAt` | DateTime? | Date d'envoi de la relance « toujours d'actualité ? » restée sans réponse ; NULL = aucune relance en cours, remis à NULL par toute modification de l'offre, qui vaut confirmation (spec 034) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[status, type]`, `[authorId]`, `[status, renewalRequestedAt]`

#### `job_notification_subscriptions`

Préférences d'alerte d'un utilisateur sur le module Emploi (une ligne par utilisateur) : canaux (in-app, email) et catégories suivies. Indépendant du domaine de notification `jobs`, les deux réglages s'appliquant en cumul.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `userId` | String | Ref vers `users` (cascade delete), unique |
| `inApp` | Boolean | Alerte in-app (défaut `true`) |
| `email` | Boolean | Alerte par email (défaut `false`) |
| `wantEmploi` | Boolean | Suivre les offres d'emploi (défaut `true`) |
| `wantStage` | Boolean | Suivre les offres de stage (défaut `true`) |
| `wantAlternance` | Boolean | Suivre les offres d'alternance (défaut `true`) |
| `wantSeekers` | Boolean | Suivre les profils de chercheurs d'emploi (défaut `false`) |
| `wantFreelanceMissions` | Boolean | Suivre les missions freelance (défaut `false`) |
| `wantFreelanceProfiles` | Boolean | Suivre les profils freelance (défaut `false`) |

Unicité : `[userId]`

#### `job_seekers`

Annonce d'un membre à la recherche d'un emploi, d'un stage ou d'une alternance.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `title` | String (VarChar 200) | Titre |
| `wantEmploi` | Boolean | Recherche un emploi (défaut `false`) |
| `wantStage` | Boolean | Recherche un stage (défaut `false`) |
| `wantAlternance` | Boolean | Recherche une alternance (défaut `false`) |
| `sector` | String? (VarChar 150) | Secteur |
| `location` | String? (VarChar 150) | Lieu |
| `remote` | Boolean | Télétravail accepté (défaut `false`) |
| `availableFrom` | DateTime? | Disponible à partir du |
| `description` | String (Text) | Description |
| `contactEmail` | String? (VarChar 150) | Email de contact |
| `contactUrl` | String? (VarChar 500) | Lien de contact |
| `status` | `JobSeekerStatus` | `ACTIVE` (défaut) \| `FOUND` \| `ARCHIVED` |
| `authorId` | String | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[status]`, `[authorId]`

#### `job_last_seen`

Dernière consultation du module Emploi par un utilisateur (une ligne par utilisateur), pour repérer les nouveautés depuis sa dernière visite.

| Champ | Type | Description |
|---|---|---|
| `userId` | String (clé primaire) | Ref vers `users` (cascade delete) |
| `seenAt` | DateTime | Date de dernière consultation (défaut maintenant) |

#### `freelance_missions`

Mission freelance proposée par un membre.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `title` | String (VarChar 200) | Titre |
| `domain` | String (VarChar 150) | Domaine |
| `duration` | String? (VarChar 100) | Durée |
| `dailyRate` | String? (VarChar 100) | Taux journalier (texte libre) |
| `hourlyRate` | String? (VarChar 100) | Taux horaire (texte libre) |
| `modality` | `FreelanceModality` | `REMOTE` (défaut) \| `ONSITE` \| `HYBRID` |
| `location` | String? (VarChar 150) | Lieu |
| `description` | String (Text) | Description |
| `contactEmail` | String? (VarChar 150) | Email de contact |
| `contactUrl` | String? (VarChar 500) | Lien de contact |
| `status` | `FreelanceMissionStatus` | `ACTIVE` (défaut) \| `FILLED` \| `ARCHIVED` |
| `authorId` | String | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[status]`, `[authorId]`

#### `freelance_profiles`

Profil de freelance proposant ses services.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `title` | String (VarChar 200) | Titre |
| `domain` | String (VarChar 150) | Domaine |
| `dailyRate` | String? (VarChar 100) | Taux journalier (texte libre) |
| `hourlyRate` | String? (VarChar 100) | Taux horaire (texte libre) |
| `modality` | `FreelanceModality` | `REMOTE` (défaut) \| `ONSITE` \| `HYBRID` |
| `location` | String? (VarChar 150) | Lieu |
| `availableFrom` | DateTime? | Disponible à partir du |
| `description` | String (Text) | Description |
| `contactEmail` | String? (VarChar 150) | Email de contact |
| `contactUrl` | String? (VarChar 500) | Lien de contact |
| `status` | `FreelanceProfileStatus` | `ACTIVE` (défaut) \| `UNAVAILABLE` \| `ARCHIVED` |
| `authorId` | String | Ref vers `users` |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Index : `[status]`, `[authorId]`

### Enums emploi

#### `JobOfferType`

| Valeur | Description |
|---|---|
| `EMPLOI` | Offre d'emploi |
| `STAGE` | Offre de stage |
| `ALTERNANCE` | Offre d'alternance |

#### `JobOfferStatus`

| Valeur | Description |
|---|---|
| `PUBLISHED` | Offre publiée (défaut) |
| `ARCHIVED` | Offre archivée |

#### `JobSeekerStatus`

| Valeur | Description |
|---|---|
| `ACTIVE` | Recherche en cours (défaut) |
| `FOUND` | Le chercheur a trouvé |
| `ARCHIVED` | Annonce archivée |

#### `FreelanceModality`

| Valeur | Description |
|---|---|
| `REMOTE` | À distance (défaut) |
| `ONSITE` | Sur site |
| `HYBRID` | Hybride |

#### `FreelanceMissionStatus`

| Valeur | Description |
|---|---|
| `ACTIVE` | Mission ouverte (défaut) |
| `FILLED` | Mission pourvue |
| `ARCHIVED` | Mission archivée |

#### `FreelanceProfileStatus`

| Valeur | Description |
|---|---|
| `ACTIVE` | Profil actif (défaut) |
| `UNAVAILABLE` | Freelance indisponible |
| `ARCHIVED` | Profil archivé |


### Module Assistant

Spec 075. Les fiches fournies vivent dans le code (`src/modules/assistant/knowledge/`) ; la base
ne garde que ce que le Super Admin ajoute ou corrige, fusionné à la lecture. Aucune conversation
n'est stockée.

| Table | Rôle |
|---|---|
| `assistant_settings` | Une ligne `instance` : assistant activé (désactivé par défaut) |
| `assistant_church_settings` | Coupure par église (`disabled`) ; absence de ligne = suit l'instance |
| `assistant_entries` | `CUSTOM` (fiche ajoutée) ou `OVERRIDE` d'une fiche fournie (`builtinKey`, texte vide = masquage seul) |
| `assistant_aliases` | Formulation rattachée à une fiche (`entryKey`) depuis une question à traiter |
| `assistant_pending_questions` | Question anonymisée sans réponse ou jugée « Pas utile », regroupée (`count`), **sans compte ni église** |
| `assistant_daily_stats` | Compteurs d'instance par jour (questions, réponses, données, avis) |
| `assistant_embeddings` | Cache des vecteurs du modèle de sens (empreinte SHA-256 + modèle) |

`users.assistantPersona` (`NIA` par défaut, `KOI`) : personnage choisi dans « Mon profil ».

### Module Dons

#### `giving_pages`

Page publique « Donner » d'une église (spec 065) : une ligne au plus par église, créée au premier
enregistrement (avant, `/finances/dons` propose des textes par défaut, page inactive). Chaque section a son
interrupteur d'affichage ; la page publique `/donner/<slug>` ne montre que les sections activées
et complètes.

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String (unique) | Ref vers `churches` (suppression en cascade) |
| `enabled` | Boolean | Page publiée ; inactive, la page publique répond « non disponible » |
| `intro` | String? (Text) | Introduction |
| `onlineEnabled` / `onlineUrl` / `onlineDescription` / `onlineNote` | Boolean / String? | Don en ligne : lien https (VarChar 500), explication, note sous le bouton (VarChar 200) |
| `transferEnabled` / `beneficiary` / `iban` / `bic` / `transferReference` | Boolean / String? | Virement : bénéficiaire (140), IBAN normalisé sans espaces (34, clé mod 97 vérifiée), BIC (11), libellé (140) |
| `onsiteEnabled` / `checkPayee` / `onsiteText` | Boolean / String? | Sur place : ordre des chèques (140), consigne (enveloppe remise par l'accueil) |
| `taxReceiptEnabled` / `taxReceiptText` | Boolean / String? | Reçu fiscal (texte propre à chaque église, aucun défaut) |
| `verseText` / `verseReference` | String? | Verset de bas de page, repris sur la slide (référence VarChar 80) |
| `contactEmail` / `address` / `socialHandle` | String? | Pied de page |
| `shortUrl` | String? (VarChar 255) | Adresse courte facultative (https), cible du QR code et seule adresse écrite sur la slide |
| `pageChurchNameShown` / `pageChurchNameSize` | Boolean / `GivingNameSize` | Nom de l'église sur la page publique : affiché, taille `SMALL` (défaut), `MEDIUM` ou `LARGE` (spec 066) |
| `slideChurchNameShown` / `slideChurchNameSize` | Boolean / `GivingNameSize` | Même réglage pour la slide, indépendant |
| `logoKey` | String? (VarChar 255) | Clé de stockage du logo (`giving/<churchId>/logo-<uuid>.png`, nouvelle clé à chaque dépôt) ; écrite uniquement par le dépôt/retrait du logo |
| `pageLogoShown` / `slideLogoShown` | Boolean | Affichage du logo sur la page et sur la slide (sans effet sans logo) |
| `updatedById` | String? | Ref vers `users`, auteur de la dernière modification (SetNull) |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

Toute modification est journalisée (`audit_logs`, `entityType: "GivingPage"`). Un changement
de bénéficiaire, d'IBAN, de BIC, de lien de don en ligne, de l'affichage du virement ou du don en
ligne, le dépôt, le remplacement ou le retrait du logo, ou la désactivation de la page, alerte `churches.accountingEmails` (à défaut les Admins,
domaine de notification `giving`).

### Module Pilotage financier (`finance-delegation`)

Spec 106, ADR-0040. Aucune écriture comptable n'y est gardée : elles restent dans l'église pilotée.

- `finance_delegations` : `ownerChurchId` (confie), `delegateChurchId` (pilote, nul tant que le code
  n'est pas accepté), `status` (`PENDING`, `ACTIVE`, `REVOKED`), `liveKey` (unique, = église qui
  confie tant que la ligne est vivante : une seule à la fois), `capabilities` (tableau JSON de clés),
  `codeHash` (SHA-256, effacé à l'acceptation) et `codeExpiresAt`, `allAccountants`, dates et auteurs.
- `finance_delegation_members` : personnes nommées, une fois par délégation. Seules, elles
  n'ouvrent rien : le rôle dans l'église qui pilote est relu à chaque requête.

### Module Formulaires (`forms`)

Spec 079, ADR-0030. Questions typées en lignes, réponses en JSON par question, validées par un
schéma construit à partir des questions (`@/modules/forms`). Toutes les tables descendent de
`forms` (cascade).

- **`forms`** : `churchId`, `slug` (unique par église), `title`, `description`, `kind`
  (`REGISTRATION`, `PARTICIPATION`, `SURVEY`), `access` (`PUBLIC`, `MEMBERS`), `anonymous` (figé
  dès la première réponse), `status` (`DRAFT`, `PUBLISHED`, `CLOSED`), `opensAt`, `closesAt` (fin
  des réponses, puis clôture automatique), `maxResponses`, `waitlistEnabled`, `offerHoldHours`
  (48), `retentionMonths` (12, 24 au plus, à compter de `closedAt`), `eventId` /
  `ticketingEventId` (set null ; participation seulement, événement de la même église vérifié par
  `src/app`), `purgedAt`, `totals` (JSON conservé après la purge),
  `deletedAt`, `notifiedCount` (signal regroupé au secrétariat), `createdById`.
- **`form_questions`** : `position`, `type` (13 types), `label`, `help`, `required`, `config`
  (bornes d'un nombre ; `participation` : `attendance` pour « Je viens », `companions` pour le
  nombre d'accompagnants, lot 3), `conditionQuestionId` / `conditionValue` (affichage conditionnel sur une
  question précédente).
- **`form_choices`** : `position`, `label`, `capacity` (places, null = illimité).
- **`form_responses`** : `status` (`CONFIRMED`, `WAITLISTED`, `OFFERED`, `CANCELLED`, `DECLINED`,
  `EXPIRED`), `userId` (set null), `contactEmail` et `contactKey` (empreinte HMAC pour les
  doublons), `waitingOn`, `offerExpiresAt`, `manageSalt` / `manageHash` (jeton de gestion dérivé,
  empreinte seule), `submittedOn` (jour), `createdAt` (posé par le code : jour seul pour un
  sondage anonyme), `modifiedAt`, `cancelledAt`. Une réponse anonyme n'a ni compte, ni email, ni
  identifiant daté (UUID v4).
- **`form_answers`** : `value` (JSON), unique par réponse et question.
- **`form_response_choices`** : choix retenus, pour compter les places (réponses confirmées ou à
  qui une place est proposée).
- **`form_anonymous_receipts`** : `(formId, keyHash)` — « ce compte a répondu », sans date ni lien
  vers la réponse.
- **`form_sessions`** (lot 2) : `position`, `label`, `startDate` (date), `days` (1 ou 2).
- **`form_levels`** : `sessionId` (cascade), `position`, `code`, `label`, `capacity`, `isEntry`
  (niveau d'entrée : « niveau précédent suivi » non demandé). `form_responses.sessionId`,
  `levelId` (set null) et `previousLevelDone` portent le choix ; les places d'un niveau se
  comptent comme celles d'un choix (confirmées ou proposées). `waitingOn` désigne le niveau ou le
  choix attendu en liste d'attente.
- **`form_facilitators`** : `(formId, userId)` unique, `allScope` ; **`form_facilitator_scopes`** :
  `sessionId`, `levelId` (null = toute la session).
- **`form_attendance`** : `(responseId, day, half)` — `half` `AM`/`PM`, `present`, `updatedById`,
  `updatedAt` (la dernière saisie l'emporte).

La tâche `forms` (15 min) fait expirer les places proposées non confirmées (place proposée au
suivant), clôture à la fin des réponses (le lendemain de la dernière session pour une inscription
à sessions) et signale les nouvelles réponses ; la
tâche `forms-purge` (quotidienne) calcule `totals` puis efface les réponses au terme de la
conservation.

### Module Campagnes de collecte (`campaigns`)

Spec 090, ADR-0032. Une campagne regroupe des questionnaires (définition JSON versionnée), affectés
à des entités répondantes. Toutes les tables descendent de `campaigns` (cascade).

- **`campaigns`** : `churchId`, `key` (clé stable de la définition ; unique par église, l'import est
  idempotent dessus), `title`, `description`, `periodStart` / `periodEnd` (dates), `dueAt`,
  `status` (`DRAFT`, `OPEN`, `CLOSED`), `fileRetentionDays` (30, à compter de `closedAt`), `messageTemplates` (JSON nullable, spec 091 : modèles de messages
  `{ initial?, progress?, collective?, individual?, overdue?, resubmission? }`, absent = textes par défaut), `rules`
  (JSON : règles de cohérence déclaratives, jamais bloquantes), `definitionHash`, `openedAt`,
  `closedAt`, `filesPurgedAt`, `createdById` (set null).
- **`campaign_managers`** : clé `(campaignId, userId)`, `addedById`. Une donnée, pas une permission.
- **`campaign_forms`** : `campaignId`, `key` (unique par campagne), `title`, `position`,
  `confidential` (réservé aux gestionnaires et aux répondants), `definition` (JSON
  `{ intro?, sections }` validé par `campaignDefinitionSchema`), `definitionHash`, `revision`
  (incrémentée à chaque modification importée).
- **`campaign_assignments`** : `formId`, `campaignId` et `churchId` (dénormalisés pour les
  contrôles d'accès), `key` (unique par questionnaire), `label`, `position`, `dueAt`, `status`
  (`NOT_STARTED`, `IN_PROGRESS`, `SUBMITTED`, `CHANGES_REQUESTED`, `VALIDATED`), `startedAt`,
  `submittedAt` / `submittedById` / `submittedByName`, `reviewReason` / `reviewedAt` /
  `reviewedById` (correction demandée), `validatedAt` / `validatedById`, `pastoralValidated`
  (case « validé par la Pasteure »), `lastRemindedAt`, `dueReminderSentAt` (relance J-2, prise une
  seule fois), `definitionRevision` (révision du questionnaire à la soumission).
- **`campaign_respondents`** : `assignmentId`, `userId` (compte de l'église, cascade) **ou**
  `name` + `email` (personne sans compte), `tokenSalt` / `tokenHash` (unique ; jeton personnel
  dérivé par HMAC, empreinte SHA-256 seule), `addedById`. Unique par `(assignmentId, userId)`.
- **`campaign_answers`** : `assignmentId`, `code` (item ou champ de groupe), `value` (JSON),
  `qualifier`, `note` (1000 car.), `updatedById` / `updatedByName`. Unique par
  `(assignmentId, code)`.
- **`campaign_files`** : `assignmentId`, `campaignId`, `churchId`, `requestCode`, `storageKey`,
  `name`, `mime`, `size`, `sha256`, `uploadedById` / `uploadedByName`, `uploadedAt`. Supprimés par
  la purge quotidienne (tâche `campaigns`) après la conservation.

### Enums campagnes

- **`CampaignStatus`** : `DRAFT`, `OPEN`, `CLOSED`
- **`CampaignAssignmentStatus`** : `NOT_STARTED`, `IN_PROGRESS`, `SUBMITTED`, `CHANGES_REQUESTED`,
  `VALIDATED`
- **`CampaignQualifier`** : `EXACT`, `ESTIMATE` (estimation), `TO_RESEARCH` (à rechercher),
  `NOT_APPLICABLE` (sans objet), `NSP` (ne sait pas)

### Module Portail d'accueil (`portal`)

Spec 094, ADR-0034. Migration additive `20261128120000_church_portal`.

- **`church_portals`** : un portail par église (`churchId` unique, cascade), `slug` unique et
  **permanent** (copié du nom court à la création), `draft` (JSON, document du moteur de pages),
  `published` (JSON nullable : seul instantané lu par le public), `publishedAt`, `publishedById`,
  `createdAt`, `updatedAt` (verrou optimiste du brouillon et de la publication).
- **`church_portal_assets`** : `portalId` (cascade), `key` (fichier principal ; `pending` tant que
  l'écriture n'est pas finie), `variants` (JSON des variantes WebP), `width`, `height`, `bytes`,
  `name`, `alt`, `createdAt`. Fichiers sous `portal/<churchId>/`.

### Guide du conseiller (`integration`)

Spec 094, ADR-0034. Migration additive `20261128140000_integration_guide`.

- **`integration_guides`** : un guide par église (`churchId` unique, cascade), `draft` (JSON),
  `published` (JSON nullable : seul instantané lu par les lecteurs), `publishedAt`,
  `publishedById`, `createdAt`, `updatedAt` (verrou optimiste).
- **`integration_guide_assets`** : `guideId` (cascade), `kind` (`IMAGE` | `PDF`), `key` (`pending`
  tant que l'écriture n'est pas finie), `variants` (JSON des variantes WebP), `width`, `height`,
  `bytes`, `name`, `alt`, `createdAt`. Fichiers sous `integration-guide/<churchId>/`.

### Module Candidatures au service (`serving`)

Spec 077. Une candidature reçue du formulaire public `/servir/<slug>` est étudiée par le Pôle Vie
des STAR (départements de fonction `VIE_DES_STAR`), puis orientée vers un ou plusieurs
départements, chacun suivant sa propre affectation.

#### `serving_applications`

| Champ | Type | Description |
|---|---|---|
| `id` | String (cuid) | Identifiant unique |
| `churchId` | String | Ref vers `churches` |
| `status` | `ServingApplicationStatus` | `RECEIVED` (reçue), `VALIDATED` (orientée), `REJECTED` (non retenue) |
| `firstName` / `lastName` / `birthDate` / `phone` / `email` | divers | Identité recopiée des questions à rôle du formulaire (spec 103), lue par l'accueil, les entretiens et les emails |
| `formVersionId` | String? | Version du formulaire remplie (`serving_form_versions`, Restrict) ; nul = formulaire par défaut (version 0, `DEFAULT_SERVING_FORM`) |
| `answers` | Json | Réponses par clé de question (valeurs du moteur `src/lib/form-engine`), photo exclue ; la fiche et le PDF se calculent sur cette paire (version, réponses) |
| `profession` … `specificDetails`, `pcncTrainings` | divers | Ancienne fiche (spec 077) : reprises dans `answers` par la migration `…_103_…`, plus écrites ; supprimées à une version ultérieure |
| `photoKey` | String | Clé de stockage de la photo, réencodée en JPEG (`serving/<churchId>/<uuid>.jpg`) |
| `consentAt` | DateTime | Consentement donné à l'envoi |
| `memberId` | String? | Ref vers `members` : fiche STAR rattachée, ou créée au premier accueil (SetNull) |
| `decidedAt` / `decidedById` / `rejectionReason` | DateTime? / String? | Validation ou non-retenue (motif visible du PVS seul) |
| `purgeWarnedAt` | DateTime? | Avertissement envoyé au PVS un mois avant l'effacement d'une candidature jamais traitée |
| `schedulingReason` / `schedulingSince` | `ServingSchedulingReason`? / DateTime? | Repère « À planifier » (spec 082) : `NO_SLOT`, `DECLINED`, `CANDIDATE_CANCELLED`, `SLOT_REMOVED`, `NO_SHOW`, `EXCUSED` ; nul quand un rendez-vous est réservé ou réalisé |
| `schedulingRemindedAt` | DateTime? | Dernière relance « À planifier » au PVS (délai `schedulingReminderDays`, renouvelée) |
| `slotsInvitedAt` | DateTime? | Dernière invitation du candidat à choisir un créneau (au plus une par vague et par 24 h) |
| `manageSalt` / `manageHash` | String? / String? (unique) | Lien « mon rendez-vous » : sel du jeton dérivé (HMAC de `SERVING_TOKEN_SECRET`) et son empreinte SHA-256 — le jeton n'est jamais stocké |
| `createdAt` / `updatedAt` | DateTime | Horodatages |

#### `serving_forms`

Formulaire de candidature d'une église (spec 103, ADR-0038). Aucune ligne = formulaire par défaut.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String (unique) | Ref vers `churches` (cascade) |
| `draft` | Json? | Brouillon (définition complète), nul = aucun brouillon |
| `draftRevision` | Int | Incrémentée à chaque enregistrement, mise en ligne ou abandon ; garde contre deux éditions concurrentes (409) |
| `draftUpdatedAt` / `draftUpdatedById` | DateTime? / String? | Dernière modification du brouillon |
| `publishedVersionId` | String? (unique) | Version en ligne, nul = formulaire par défaut |

#### `serving_form_versions`

Versions mises en ligne, **immuables**, sans donnée personnelle.

| Champ | Type | Description |
|---|---|---|
| `churchId` / `number` | String / Int | Église (cascade) et numéro (1, 2… ; unique par église) |
| `definition` | Json | Définition validée (`servingFormDefinitionSchema` + règles structurelles) |
| `publishedAt` / `publishedById` | DateTime / String? | Mise en ligne |
| `supersededAt` | DateTime? | Remplacée par une version plus récente : encore acceptée 24 h pour un candidat en cours |

#### `serving_assignments`

Une ligne par département vers lequel la candidature est orientée (suppression en cascade).

| Champ | Type | Description |
|---|---|---|
| `applicationId` / `departmentId` | String | Candidature et département |
| `status` | `ServingAssignmentStatus` | `PENDING` (en attente d'accueil), `OBSERVATION`, `CONFIRMED`, `SENT_BACK` (renvoyée au PVS) |
| `assignedById` / `assignedAt` | String / DateTime | Orientation par le PVS |
| `acceptedAt` / `acceptedById` | DateTime? / String? | Accueil par le département |
| `observationEndsAt` | DateTime? | Fin d'observation, figée à l'accueil (un changement de réglage ne touche pas l'en-cours) |
| `decidedAt` / `decidedById` / `sentBackReason` | DateTime? / String? | Confirmation ou renvoi (motif obligatoire) |
| `resolvedAt` | DateTime? | Renvoi traité par le PVS (réorientation ou non-retenue) |
| `endingReminderAt` / `overdueRemindedAt` | DateTime? | Rappel J-14 et dernière relance « échue » (tous les 7 jours) |

#### `serving_settings`

Une ligne au plus par église ; à défaut, 3 mois d'observation et 12 mois de conservation.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String (unique) | Ref vers `churches` |
| `observationMonths` | Int | Durée d'observation (1 à 12 mois) |
| `retentionMonths` | Int | Conservation d'une candidature non retenue ou jamais traitée (1 à 36 mois) |
| `schedulingReminderDays` | Int | Délai de relance « À planifier » au PVS (14 jours par défaut, 1 à 60) |
| `slotsOpenedAt` | DateTime? | Dernière création de créneaux : ouvre une vague d'invitation des candidatures « À planifier » |

#### `serving_interview_slots`

Créneaux d'entretien proposés par le PVS (spec 082), créés un par un ou en série, à l'heure de Paris.

| Champ | Type | Description |
|---|---|---|
| `churchId` | String | Ref vers `churches` (cascade) |
| `startsAt` / `durationMinutes` | DateTime / Int | Début et durée (30 min par défaut) |
| `location` / `visioUrl` | String? | Lieu ou lien de visio https, jamais les deux |
| `interviewerId` | String? | Membre du PVS qui reçoit (SetNull ; absent ou sorti de l'équipe ⇒ « à réattribuer », plus proposé) |
| `seriesId` | String? | Créneaux saisis ensemble ; chacun reste modifiable seul |
| `bookedAt` | DateTime? | Non nul : un rendez-vous actif occupe le créneau — pris par une mise à jour conditionnelle (`bookedAt` nul), un seul candidat par créneau |
| `createdById` | String? | Auteur |

#### `serving_interviews`

Rendez-vous d'une candidature (historique conservé). Il **copie** l'horaire, le lieu et la personne
qui reçoit : l'historique reste juste si le créneau change ou disparaît.

| Champ | Type | Description |
|---|---|---|
| `applicationId` | String | Candidature (cascade) |
| `slotId` | String? | Créneau (SetNull) |
| `status` | `ServingInterviewStatus` | `BOOKED`, `DONE`, `NO_SHOW`, `EXCUSED`, `CANCELLED` — « À compléter » est **calculé** (réservé, fin passée) |
| `startsAt` / `durationMinutes` / `location` / `visioUrl` / `interviewerId` | divers | Copie du créneau à la réservation, mise à jour s'il est déplacé |
| `cancelReason` | `ServingInterviewCancelReason`? | `CANDIDATE`, `PVS`, `SLOT_REMOVED`, `REJECTED` |
| `outcomeAt` / `outcomeById` | DateTime? / String? | Issue notée par une personne |
| `dayBeforeRemindedAt` / `completionRemindedAt` | DateTime? | Rappel de la veille (candidat et personne qui reçoit) et « issue à noter », pris de façon atomique |

Chaque consultation (`VIEW`) et téléchargement PDF (`EXPORT`) d'une fiche est journalisé
(`audit_logs`, `entityType: "ServingApplication"`). La tâche cron `serving` efface au terme de la
conservation la photo, puis la ligne et ses notifications ; un rendez-vous à venir libère son
créneau, sans message au candidat. Elle envoie aussi les rappels d'entretien de la veille, les
« issues à noter », les relances « À planifier » et les invitations aux nouveaux créneaux.

### Module Librairie (`bookshop`)

Spec 097, lot 1. Migration additive `20261202180000_097_bookshop_catalog`. Le stock n'est jamais
stocké : par livre et par origine, Σ réceptions + Σ ajustements `APPLIED` − allocations de vente (avoirs compris, lot 3).

- **`bookshop_origins`** : origine du stock (`OWN` fonds propre, `CONSIGNMENT` dépôt-vente), nom
  unique par église, `reversePct` (part due à l'origine), `priority` (1 = vendue en premier),
  `archivedAt`.
- **`bookshop_books`** : `code` (ISBN ou code-barres, unique par église), titre, auteur, éditeur,
  catégorie, `price`, `minStock` (seuil « stock faible »), `isPack`, `active`, `coverKey` (WebP
  ≤ 640 px sous `bookshop/<churchId>/covers/`).
- **`bookshop_pack_items`** : composition d'un pack (`packId`, `bookId`, `quantity`), jamais de
  pack dans un pack.
- **`bookshop_receipts`** : réception **immuable** (`date`, `quantity`, `unitCost`, `reversePct`
  figée depuis l'origine, `createdById`).
- **`bookshop_adjustments`** : `delta` signé, `reason` (`DAMAGE`, `LOSS`, `GIFT`, `INVENTORY`,
  `CORRECTION`), `status` (`PENDING`, `APPLIED`, `REJECTED`), déclarant et relecteur.
- **`bookshop_publisher_sites`** : boutique en ligne d'un éditeur (`publisher` unique par église,
  `url` https, `engine` `shopify`, `active`), interrogée par la recherche ISBN.


Lot 3 (caisse), migration additive `20261203090000_097_bookshop_sales` :

- **`bookshop_cash_sessions`** : session de caisse (`status` `OPEN`/`CLOSED`/`VALIDATED`,
  `openingCash`, `countedCash`, `expectedCash`, `discrepancy` + motif, événement facultatif).
  `openChurchId` (unique, nul hors session ouverte) garantit **une seule session ouverte** par
  église.
- **`bookshop_sales`** : vente ou avoir (`refundOfId`), immuable, `sellerId`, `total`,
  `idempotencyKey` unique par église, typologie anonyme de l'acheteur (`buyerGender`,
  `buyerAge`, `buyerStar`). Depuis le lot 8f, `buyerAge` ne prend que les quatre tranches de
  Koinonia (`UNDER_18`, `YOUNG_ADULT` 18–35, `ADULT` 35–65, `OVER_65`, libellés dans
  `src/lib/age-bands.ts`) — migration `20261212090000_097_bookshop_buyer_profile`, qui reclasse
  les tranches chiffrées — et `buyerGender` garde `COUPLE` pour l'historique, sans plus le proposer.
- **`bookshop_sale_lines`** : livre ou pack, `quantity` (négative pour un avoir,
  `refundOfLineId`), `unitPrice`, `discountPct`, `total`.
- **`bookshop_sale_allocations`** : répartition d'une ligne par (livre, origine, part) :
  `quantity`, `revenue`, `reversePct` et `due` figés ; leur somme est déduite du stock.
- **`bookshop_sale_payments`** : règlements (`CASH`, `CARD`, `WERO`, `CHECK`, `TRANSFER`,
  `OTHER`), somme = total au centime.

Lot 4 (trésorerie), migration additive `20261204090000_097_bookshop_treasury` :

- **`bookshop_settlements`** : reversement à une origine (`date`, `amount`, `method`,
  `treasuryAccountId` « Payé depuis » un compte de l'église ou nul = caisse de la librairie),
  suppression logique (`deletedAt`, `deletedById`).
- **`bookshop_cash_movements`** : `REMIT` (remise, sort de la librairie ; `treasuryAccountId`
  « Remis sur ») ou `TOP_UP` (apport), canal `CASH`/`WERO`, suppression logique.
- **`bookshop_daily_syncs`** : lien Metanoia par `(churchId, date)` (`externalRef`,
  `externalUrl`, `note`).
- `treasury_categories.system` gagne `BOOKSHOP_IN` et `BOOKSHOP_OUT` (créées à la première
  reprise dans une église déjà initialisée).

Lot 5 (réservations et vitrine), migration additive `20261205090000_097_bookshop_reservations` :

- **`bookshop_reservations`** : `source` (`COUNTER`, `ONLINE`), `status` (`PENDING`, `READY`,
  `SERVED`, `CANCELLED`), `customerName`, `email`, `phone`, `note`, `consentAt` (vitrine),
  `readyAt`, `closedAt`, `saleId` (unique, vente de la remise), `anonymizedAt` (365 jours après
  `closedAt`, par la tâche cron `bookshop-reservations`).
- **`bookshop_reservation_lines`** : `bookId`, `quantity`.
- **`bookshop_settings`** : une ligne par église, `storefrontEnabled` (coupé par défaut),
  `storefrontIntro`.

Lot 6 (scanner sur téléphone), migration additive `20261206090000_097_bookshop_baskets` :

- **`bookshop_baskets`** : panier envoyé du téléphone à la caisse — `createdById`, `lines` (JSON
  `[{ bookId, quantity }]`, validé à l'envoi), `takenAt`/`takenById` (prise conditionnelle). Plus
  proposé après 24 h, supprimé après 7 jours par la tâche cron `bookshop-reservations`.

Lot 8f (connexion rapide à la caisse, ADR-0037), migration `20261212100000_097_bookshop_quick_login` :

- **`bookshop_quick_logins`** : code de connexion rapide affiché en QR par l'ordinateur de la
  caisse — `churchId`, `tokenHash` (unique) et `deviceSecretHash` (empreintes SHA-256 du jeton du
  QR et du secret du cookie de l'ordinateur), `createdById`, `expiresAt` (2 minutes),
  `approvedById`/`approvedAt` (confirmation du téléphone), `consumedAt` (ouverture de la session,
  une seule fois). `createdById` (compte connecté sur l'ordinateur) **ou** `tillId` (poste enregistré,
  lien de démarrage). Sans clé étrangère ; supprimées après 24 h à la création d'un nouveau code.
- **`bookshop_tills`** : poste de caisse enregistré — `churchId`, `name`, `keyHash` (unique,
  empreinte SHA-256 de la clé gardée par l'ordinateur dans le cookie `koinonia-till`),
  `createdById`, `lastUsedAt`, `revokedAt`/`revokedById` (retrait). Sans clé étrangère.

Lot 7 (commandes entre églises, ADR-0036), migration `20261207090000_097_bookshop_orders` :

- **`bookshop_catalog_shares`** : octroi fournisseur → invitée (`supplierChurchId`,
  `clientChurchId` uniques ensemble, `revokedAt`).
- **`bookshop_orders`** : deux églises (`supplierChurchId`, `clientChurchId`), `status` (`DRAFT`,
  `SENT`, `RECEIVED`, `PREPARING`, `READY`, `DELIVERED`, `SETTLED`, `CANCELLED`), dates d'étape,
  `saleId` (unique, vente de la remise), `settledMethod`, `closedAt`, `anonymizedAt`.
- **`bookshop_order_bags`** : sachet d'un fidèle — `fullName`, `phone` (lus côté invitée seulement),
  `label` (« Marie D. », seul champ lu par le fournisseur).
- **`bookshop_order_lines`** : `bagId`, `bookId` (livre du fournisseur), `quantity`, `unavailable`.
- `bookshop_sales.sessionId` devient facultatif (remise d'une commande hors caisse) et
  `bookshop_sales.clientChurchId` désigne l'église cliente ; `bookshop_settings.lowStockThreshold`
  (3 par défaut).
- Reprise d'eLib (lot 2) : `bookshop_settings.importStatus` (`IMPORTING` = mode reprise,
  `SWITCHED` = bascule prononcée, vide = librairie jamais reprise), `importedAt`, `importReport`
  (résumé du dernier contrôle), `switchedAt`, `switchedById` ; noms historiques des vendeurs
  eLib sans compte (`bookshop_sales.sellerName`, `bookshop_cash_sessions.openedByName` /
  `closedByName`, `bookshop_cash_movements.createdByName`) ; âges `YOUNG_ADULT` et `ADULT`
  (repris d'eLib, jamais proposés à la caisse).

## Seed (données initiales)

Le script `prisma/seed.ts` crée :

- **1 église** : ICC Rennes (`icc-rennes`)
- **7 ministères** avec leurs départements :
  - Accueil (Accueil, Protocole, Parking)
  - Louange (Choristes, Musiciens, Son, Vidéo/Régie)
  - Communication (Réseaux sociaux, Design, Photographie, Vidéographie)
  - Intercession (Intercession culte, Intercession permanente)
  - Enseignement (École du dimanche, Adolescents, Jeunes adultes)
  - Technique (Son, Lumière, Multimédia, Streaming)
  - Service d'ordre (Sécurité, Premiers secours)
- **3-5 membres fictifs** par département
- **4 cultes hebdomadaires** + **1 soirée de prière**
- **Tous les départements** liés au premier événement

## Migrations

Depuis v0.5.0, le projet utilise **Prisma Migrate** pour gérer les évolutions du schéma.

### Workflow développement

```bash
npm run db:migrate         # creer et appliquer une migration (dev)
npm run db:push            # appliquer le schema directement (prototypage rapide)
npm run db:seed            # charger les donnees initiales
npm run db:reset           # reinitialiser la base + re-appliquer les migrations + seed
```

### Workflow production

```bash
npm run db:migrate:deploy  # appliquer les migrations en production (non-interactif)
```

### Migration baseline

La migration `0_init` contient le schéma complet initial. Pour une base existante (pré-v0.5.0), marquer cette migration comme déjà appliquée :

```bash
npx prisma migrate resolve --applied 0_init
```

### Ajouter une migration

1. Modifier `prisma/schema.prisma`
2. Lancer `npm run db:migrate` — Prisma génère le SQL et l'applique
3. Committer le dossier `prisma/migrations/` avec le code

### Règle : ne jamais toucher à `_prisma_migrations`

`_prisma_migrations` (**un seul** underscore) est la table interne où Prisma tient l'historique
des migrations appliquées. Aucune migration ne doit la créer, la modifier ni la supprimer :
Prisma la gère seul, avant et après chaque migration.

Une migration écrite à la main a un jour créé une table `__prisma_migrations` (**deux**
underscores) — un decoy sans aucun lien avec Prisma, qu'une migration ultérieure a ensuite
supprimé. Inoffensif en pratique, mais suffisamment ressemblant pour faire croire à une
corruption de l'historique. Les deux lignes ont été retirées (issue #499).

Pour vérifier qu'un historique se rejoue proprement sans toucher à la base de dev, déployer sur
une base jetable :

```bash
docker exec koinonia-db-1 mariadb -uroot -proot -e "CREATE DATABASE koinonia_check;"
# DATABASE_URL surcharge .env (dotenv ne remplace pas une variable déjà définie)
export DATABASE_URL="mysql://root:root@127.0.0.1:3306/koinonia_check"
npx prisma migrate deploy
npx prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --exit-code
docker exec koinonia-db-1 mariadb -uroot -proot -e "DROP DATABASE koinonia_check;"
```

La CI fait exactement cela à chaque PR (job `migrations` de `.github/workflows/ci.yml`, #500) :
une migration invalide, un historique qui ne se rejoue pas ou un `schema.prisma` modifié sans
migration fait échouer le build.
