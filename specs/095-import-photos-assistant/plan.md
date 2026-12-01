# Plan technique — Import de photos piloté par un assistant IA (095)

- **Spec associée** : `./spec.md`
- **ADR** : `docs/adr/0035-jeton-delegue-hors-session.md`
- **Statut** : Validé
- **Mis à jour le** : 2026-11-30

## Vérification de conformité (constitution)

- [x] **Frontières modules** : la donnée (tickets, éléments importés) et le traitement des photos
      vivent dans `media`. La vérification des droits de l'auteur, qui touche au socle
      d'authentification et à `mcp`, est composée dans `src/app` (`media` n'importe jamais `mcp`).
      `src/app` n'importe que `@/modules/media` et `@/modules/mcp`.
- [x] **Sécurité** : les routes de session gardent leurs gardes (`requireMediaAccess`,
      `requireMediaUploadAccess`…). Les deux routes à jeton sont déclarées publiques, avec leur
      méthode, et valident le jeton puis **réévaluent les droits de l'auteur dans l'église de
      l'événement** (ADR-0035). Le `churchId` qui fait foi est celui de l'événement.
- [x] **Permissions** via `rolePermissions` (aucune nouvelle permission) : les gardes médias
      existantes sont réutilisées, en version « à session » pour l'assistant et le jeton.
- [x] **Validation** Zod sur toutes les mutations (`contract.ts`) et sur les entrées des outils
      MCP.
- [x] **Migration** Prisma additive.
- [x] **Enums** depuis `@/generated/prisma/client`.
- [x] **UI** : `src/components/ui/` (`Button`, `ConfirmModal`, `StatusChip`, `useToast`).

## Approche générale

1. **Un service unique de dépôt de photo** est extrait de la route `confirm`. Il fait le
   téléchargement depuis la quarantaine, le contrôle du contenu réel, l'empreinte, le traitement
   d'image, la création de la `MediaPhoto` et le nettoyage. La route de l'écran et l'import par
   ticket l'appellent tous les deux. Une règle ne s'écrit qu'une fois.
2. **Les gardes médias reçoivent une version booléenne à session** (`canMediaUpload(session, …)`
   …). Les `requireMedia*Access` existantes s'appuient dessus sans changer de comportement.
   L'assistant et le jeton s'en servent avec la session reconstruite de l'auteur.
3. **Tickets d'import** (module `media`) : création, vérification par empreinte, quota,
   révocation, état. Deux routes à jeton (`sign`, `confirm`) reprennent le parcours en deux temps
   de l'écran : adresse S3 signée vers la quarantaine, puis confirmation.
4. **Outils MCP** : une lecture `media_events` (question de données, liste blanche `MCP_TOOLS`),
   trois paires « aperçu puis confirmation » (créer des événements, ouvrir un ticket, révoquer un
   ticket) et une lecture `media_import_status`.
5. **Script PowerShell** statique servi par Koinonia, et **section « Imports par l'assistant »**
   sur la page de l'événement (tickets actifs, révocation, lien vers le script).
6. **Tâche cron** : purge de la quarantaine abandonnée, bilan d'audit des tickets terminés,
   nettoyage des anciens éléments.

Une seule PR vers `main`, découpée en commits par étape (voir `tasks.md`).

## Valeurs fixées

| Paramètre | Valeur | Raison |
|---|---|---|
| Durée de validité d'un ticket | **6 h** | Couvre l'envoi de 2 000 photos retouchées sur une connexion domestique lente, avec une reprise, sans laisser un jeton actif d'une journée sur l'autre |
| Photos par ticket (maximum) | **2 000** par défaut et au plus (l'assistant peut demander moins) | Un culte retouché fait 100 à 600 photos, un rattrapage de plusieurs cultes se découpe en plusieurs tickets (un par événement) |
| Événements créés en une confirmation | **20** | Un trimestre de cultes. Au-delà, le résumé deviendrait illisible |
| Débit des routes à jeton | 600 appels/min par ticket, 1 200/min par IP | 8 envois en parallèle × 2 appels par photo, avec marge |
| Quarantaine abandonnée | purgée après **1 h** | L'adresse signée vit 5 min |
| Éléments d'import (noms de fichiers, motifs) | supprimés **30 jours** après la fin du ticket | Le suivi n'a plus d'objet. Les photos, elles, restent |

## Modèle de données

```prisma
model MediaPhoto {
  // … champs existants
  contentHash String? @db.Char(64) // SHA-256 du fichier tel qu'envoyé (avant ré-encodage), null pour l'historique
  @@index([mediaEventId, contentHash])
}

enum MediaImportItemStatus {
  RECEIVED   // adresse de dépôt délivrée, confirmation attendue
  PROCESSED  // photo créée (validée)
  DUPLICATE  // même contenu déjà présent dans l'événement
  REJECTED   // contenu refusé (motif)
}

model MediaImportTicket {
  id           String    @id @default(cuid())
  hash         String    @unique @db.Char(64) // empreinte SHA-256 du jeton kmi_…, jamais le jeton
  churchId     String
  mediaEventId String
  createdById  String
  mcpGrantId   String?   // connexion d'assistant émettrice (révoquée ⇒ ticket refusé)
  maxFiles     Int
  expiresAt    DateTime
  revokedAt    DateTime?
  revokedById  String?
  lastUsedAt   DateTime?
  summarizedAt DateTime? // bilan d'audit écrit par la tâche cron
  createdAt    DateTime  @default(now())
  // relations : church, mediaEvent (onDelete Cascade), createdBy, revokedBy (SetNull), items
  @@index([mediaEventId])
  @@index([churchId, expiresAt])
  @@map("media_import_tickets")
}

model MediaImportItem {
  id          String                @id @default(cuid())
  ticketId    String                // onDelete Cascade
  contentHash String                @db.Char(64) // annoncée par le script, revérifiée sur le contenu
  filename    String                @db.VarChar(255)
  mimeType    String                @db.VarChar(100)
  ext         String                @db.VarChar(10)
  status      MediaImportItemStatus @default(RECEIVED)
  reason      String?               @db.VarChar(255)
  photoId     String?
  createdAt   DateTime              @default(now())
  updatedAt   DateTime              @updatedAt
  @@unique([ticketId, contentHash])
  @@index([status, createdAt])
  @@map("media_import_items")
}
```

Migration additive `095_media_import`. `validatedBy` (déjà `String?`) reçoit l'**identifiant**
de l'auteur du ticket. Aucune route ne l'écrivait jusqu'ici, et l'écran pourra l'afficher plus
tard.

**Quota** : un ticket est épuisé quand le nombre de ses éléments `RECEIVED` + `PROCESSED`
atteint `maxFiles`. Les doublons et les refus ne consomment pas le quota. Un élément `RECEIVED`
qui expire sans confirmation repasse en `REJECTED` (« envoi non terminé ») et libère sa place.

## API

### Routes à jeton (nouvelles, module `media`, déclarées `public` avec `method: "POST"`)

En-tête obligatoire `Authorization: Bearer kmi_…`. Corps JSON en UTF-8. Les réponses ne
contiennent jamais le jeton.

| Endpoint | Méthode | Accès | Entrée | Sortie |
|---|---|---|---|---|
| `/api/media/import/sign` | POST | ticket valide + droits de l'auteur réévalués | `{ filename, mimeType, size, sha256 }` | `{ status: "UPLOAD", itemId, url, headers }` ou `{ status: "DUPLICATE" }` |
| `/api/media/import/confirm` | POST | idem | `{ itemId }` | `{ status: "PROCESSED", photoId }` ou `{ status: "DUPLICATE" }` ou `{ status: "REJECTED", reason }` |

Contrôles communs (`src/app/api/media/import/_ticket.ts`, composé côté app) :
1. Le débit est limité par IP, avant toute requête en base.
2. L'en-tête doit être bien formé (`/^Bearer (kmi_[A-Za-z0-9_-]{43})$/`), sinon `401` avec un
   message unique.
3. Recherche par empreinte. Ticket inconnu : `401`. Révoqué, expiré ou épuisé (pour `sign`) :
   `403` avec l'état, que le script affiche.
4. Débit limité par ticket.
5. **Droits de l'auteur** : `buildSessionForUser(createdById)` doit réussir (sinon `403`), puis
   `canMediaUpload(session, churchId, "PHOTOS") && canMediaReview(session, churchId, "PHOTOS")`,
   `isMcpEnabled(churchId)`, et la connexion `mcpGrantId` doit être non révoquée. Sinon `403`
   « droits retirés ».
6. `lastUsedAt` est mis à jour.

`sign` : `validatePhotoFile` (type annoncé et taille ≤ 50 Mo). Si une photo de même empreinte
existe déjà dans l'événement, la route répond `DUPLICATE` (élément noté `DUPLICATE`). Si un
élément de même empreinte existe déjà pour ce ticket et qu'il est `RECEIVED`, on redélivre une
adresse (reprise). S'il est `PROCESSED`, on répond `DUPLICATE`. Sinon, on vérifie le quota sous
transaction, on crée l'élément et on délivre une adresse PUT signée vers
`quarantine/media-events/{eventId}/import-{itemId}.{ext}` (durée de 5 min, existante).

`confirm` : l'élément doit appartenir au ticket et être `RECEIVED`. On appelle le service
partagé `storeEventPhoto` avec `expectedHash` (sha256 annoncé) et
`approve: { by: createdById }`. Un refus du contenu donne `REJECTED` avec un motif, et la
quarantaine est supprimée dans tous les cas.

### Routes de session (nouvelles, sous `/api/media-events`, déjà déclarées `api`)

| Endpoint | Méthode | Permission | Entrée | Sortie |
|---|---|---|---|---|
| `/api/media-events/[id]/import-tickets` | GET | `requireMediaAccess(église de l'événement, "PHOTOS")`, puis filtre : `media:manage` (rôle) voit tous les tickets actifs, sinon seulement les siens | — | `[{ id, author, createdAt, expiresAt, maxFiles, received, processed, duplicates, rejected, state }]` |
| `/api/media-events/[id]/import-tickets/[ticketId]` | DELETE | auteur du ticket **ou** `media:manage` par rôle dans l'église de l'événement | — | `{ revoked: true }` |

### Route existante modifiée

`/api/media-events/[id]/photos/confirm` (POST) appelle `storeEventPhoto` (statut `PENDING`,
sans `approve`). Son contrat d'entrée et de sortie est inchangé. Effet nouveau : l'empreinte est
stockée, et le contenu réel est contrôlé (format JPEG, PNG ou WebP, taille réelle ≤ 50 Mo).

## Services / logique métier

### `src/lib/auth.ts`

- `requireMediaGate` est découpé en un prédicat exporté
  `canMediaGate(session, churchId, permission, teamCheck)`. Il est exposé sous la forme
  `canMediaView/canMediaUpload/canMediaReview(session, churchId, domain)`. Les
  `requireMedia*Access` deviennent `requireAuth()` suivi de ce prédicat, sinon `FORBIDDEN`, avec
  un comportement identique. Les tests existants (`auth-media-domain`, `auth-media-collections`)
  doivent rester verts.

### `src/modules/media/services/photo-upload.ts` (nouveau)

```ts
storeEventPhoto(input: {
  mediaEventId: string; quarantineKey: string; filename: string; declaredMimeType: string;
  expectedHash?: string;                 // import : refus si le contenu diffère
  approve?: { by: string; at?: Date };   // import : APPROVED + validatedAt/validatedBy
}): Promise<{ photo: MediaPhoto } | { rejected: string }>
```

Étapes :
1. `downloadFile`.
2. La taille réelle doit être ≤ `MAX_PHOTO_SIZE`.
3. Calcul du SHA-256 et comparaison avec `expectedHash` s'il est fourni.
4. `sharp().metadata()` : le format réel doit être `jpeg`, `png` ou `webp`, sinon refus
   « contenu non reconnu comme une photo JPEG, PNG ou WebP ».
5. `processImage`.
6. Création de la photo (avec `filename` normalisé en NFC, la taille **réelle** et
   `contentHash`), envoi des variantes, mise à jour des clés.
7. `deleteMediaFile(quarantineKey)` dans `finally`.

La route de l'écran convertit `{ rejected }` en `ApiError(400, motif)`. Les messages existants
(« Fichier introuvable — re-uploadez la photo ») sont conservés.

### `src/modules/media/services/import-tickets.ts` (nouveau)

- `createImportTicket({ churchId, mediaEventId, createdById, mcpGrantId, maxFiles, ttlMs })` :
  génère `kmi_` + 32 octets aléatoires (base64url), stocke l'empreinte et renvoie
  `{ token, ticket }`. Le jeton n'est rendu qu'ici.
- `findTicketByToken(token)` (forme puis empreinte), `ticketState(ticket, counts, now)` :
  `ACTIVE | EXPIRED | EXHAUSTED | REVOKED`.
- `reserveImportItem(ticket, file)` (transaction, quota, doublons) et
  `completeImportItem(itemId, result)`.
- `revokeImportTicket(ticketId, byUserId)`, `listEventImportTickets(mediaEventId, filter)`,
  `importStatus({ ticketId? , mediaEventId? })` (compteurs et 20 derniers refus avec motif).
- `runMediaImportMaintenance(now)` :
  - les éléments `RECEIVED` de plus d'1 h passent en `REJECTED` et leur quarantaine est
    supprimée ;
  - pour les tickets terminés (expirés, révoqués ou épuisés sans activité depuis 1 h) non encore
    résumés : `logAudit({ action: "IMPORT", entityType: "MediaEvent", details: { ticketId,
    processed, duplicates, rejected } })`, puis `summarizedAt` ;
  - les éléments des tickets terminés depuis plus de 30 jours sont supprimés.

### `src/modules/media/services/events.ts` (nouveau, extrait de la route)

`createMediaEvent({ churchId, name, date, description, planningEventId, createdById })` reprend
la règle actuelle (événement du planning de la même église) et `logAudit`. Il est appelé par
`POST /api/media-events` et par l'action MCP. Ajout de `findDuplicateMediaEvents(churchId,
[{ name, date }])` (nom comparé sans casse ni espaces de bord, même jour à l'heure de Paris).

### Cron

`{ key: "media-import-maintenance", module: "media", schedule: { kind: "interval", minutes:
60 }, run }` dans `src/app/api/cron/route.ts`, documenté dans
`docs/deploiement/exploitation.md`.

## Assistant IA / MCP

- **Prédicats** (`knowledge/types.ts` `PREDICATES` + `_viewer.ts`, calculés avec les
  `canMedia*` sur la session) :
  - `mediaPhotosViewer` (voir) ;
  - `mediaPhotosUploader` (créer des événements) ;
  - `mediaPhotosImporter` (envoyer **et** valider).
- **Lecture `media_events`** : question de données `media.events`
  (`src/app/api/assistant/_data/media.ts`, source `{ module: "media" }`), entrée `MCP_TOOLS`
  (`"media.events": null`). L'audience vient d'une fiche `kind: "data"` (`mediaPhotosViewer`).
  Chaque élément donne le nom, la date, l'événement du planning lié et les compteurs par
  statut. Le tri est du plus récent au plus ancien. Paramètre `month` pris en charge.
- **Actions** (`src/app/api/mcp/_actions/media.ts`, `ACTION_LABELS`, enregistrées dans
  `MCP_ACTIONS`) :

| Outil | Genre | Disponible si | Effet |
|---|---|---|---|
| `create_media_events_preview` / `_confirm` | aperçu / confirmation | `mediaPhotosUploader` | 1–20 `{ name, date, description?, planningEventId? }`. L'aperçu signale les doublons (ignorés) et liste, pour chaque événement sans lien, les événements de l'église du même jour (`id`, titre, heure) à proposer. Le lien n'est posé que si `planningEventId` est fourni et appartient à l'église. L'empreinte couvre les doublons et les événements de planning cités |
| `media_import_ticket_preview` / `_confirm` | aperçu / confirmation | `mediaPhotosImporter` | `{ mediaEventId, maxFiles? }`. L'aperçu donne l'événement, le plafond, l'expiration et la mention « validées à votre nom ». La confirmation revérifie les droits, crée le ticket et renvoie **une fois** le jeton, la commande exacte et l'adresse du script. L'empreinte couvre l'existence de l'événement dans l'église |
| `revoke_media_import_ticket_preview` / `_confirm` | aperçu / confirmation | `mediaPhotosUploader` (revérifié : auteur ou `media:manage`) | `{ ticketId }` |
| `media_import_status` | lecture | `mediaPhotosViewer` | `{ ticketId? , mediaEventId? }` : compteurs, état, refus avec motif. N'affiche jamais le jeton |

- Toutes les confirmations passent par `withAuditContext({ via: "mcp" }, …)`.
- Commande rendue à la confirmation du ticket (Windows) :
  ```powershell
  $env:KOINONIA_TICKET = 'kmi_…'
  powershell -NoProfile -ExecutionPolicy Bypass -File .\koinonia-import-photos.ps1 `
    -Source 'D:\…\3_TRAITEES' -Koinonia 'https://koinonia…'
  # puis, après la simulation : ajouter -Appliquer
  ```
  Le chemin `-Source` est laissé à compléter : Koinonia ne le connaît pas.

## Script PowerShell

`public/outils/koinonia-import-photos.ps1`, servi tel quel (fichier statique, aucun secret),
**UTF-8 avec BOM** (sinon PowerShell 5.1 lit mal les accents du script). Fins de ligne CRLF.

- **Paramètres** : `-Source` (obligatoire, `-LiteralPath`), `-Koinonia` (adresse), `-Threads`
  (8), `-Appliquer` (switch : sans lui, simulation), `-Journal` (chemin du CSV, par défaut à côté
  du dossier source).
- **Ticket** : `$env:KOINONIA_TICKET`, sinon `Read-Host -AsSecureString` converti en mémoire. Il
  n'est jamais écrit, affiché ni journalisé, et la variable locale est effacée à la fin.
- **Fichiers** :
  - `Get-ChildItem -LiteralPath $Source -File` (non récursif : un dossier `3_TRAITEES`) ;
  - extensions `.jpg .jpeg .png .webp` et taille ≤ 50 Mo, le reste est noté « ignoré » avec la
    raison ;
  - noms normalisés en NFC à l'envoi.
- **Envoi** :
  - `RunspacePool` (1..Threads). Par fichier : `Get-FileHash -Algorithm SHA256`, puis `sign`
    (corps encodé en **octets UTF-8** et `Content-Type: application/json; charset=utf-8`,
    obligatoire en 5.1), puis `PUT` vers l'adresse signée (`-InFile`, `Content-Type` signé),
    puis `confirm` ;
  - TLS 1.2 forcé (`[Net.ServicePointManager]::SecurityProtocol`) ;
  - `-UseBasicParsing` ;
  - nouvelles tentatives (3, avec attente) sur les erreurs réseau et 5xx, arrêt immédiat sur
    401/403 (ticket expiré, révoqué ou droits retirés), avec le message du serveur.
- **Reprise** : le journal CSV existant est relu et les fichiers `envoyé`/`déjà présent` sont
  sautés. Côté serveur, l'idempotence par empreinte couvre les cas restants.
- **Sorties** : CSV `fichier;statut;motif` (UTF-8 BOM, séparateur `;` pour Excel FR) et bilan à
  l'écran : à envoyer ou envoyées, déjà présentes, refusées, ignorées.
- **Compatibilité** : PowerShell 5.1 et 7 (pas d'opérateurs propres à 7 : `??`, `?.`,
  `ForEach-Object -Parallel`).

## UI / composants

- `MediaEventDetail.tsx` : section **« Imports par l'assistant »**, visible si au moins un
  ticket est actif pour l'utilisateur (endpoint GET ci-dessus). Pour chaque ticket : auteur,
  ouverture, expiration, reçues / maximum, `StatusChip` d'état, bouton « Révoquer »
  (`ConfirmModal`, `useToast`). La section propose aussi un lien « Télécharger le script
  d'import » et une aide d'une ligne (« ouvrez un ticket depuis votre assistant IA »), pour les
  utilisateurs qui peuvent envoyer et valider (`canImport` calculé dans la page serveur).
- Le chemin du script est une ressource statique, pas un écran : il est construit par une
  constante dans `paths.ts` (`paths.static.importPhotosScript()`) pour satisfaire le cliquet des
  littéraux. À vérifier au cliquet : sinon, constante dans le module `media`.
- Mobile : la section est une liste empilée, sans tableau. Le bouton fait 44 px de haut.

## Documentation

- `CLAUDE.md` : sections du module `mcp` (outils médias, ticket) et médias (import par ticket,
  photos validées d'office).
- `docs/auth.md` : mode d'accès par jeton délégué.
- ADR-0035, `docs/adr/README.md`.
- Fiches de l'assistant :
  - mise à jour de `KB-111` ;
  - nouvelle fiche « Importer des photos avec mon assistant IA » (`mediaPhotosImporter`) ;
  - fiche de données `media.events`.
- `GuideContent.tsx` (section Photos), `docs/openapi.json` (`npm run openapi`), `CHANGELOG.md`
  (rubrique « Non publié »), `docs/deploiement/exploitation.md` (tâche cron).

## Décisions & alternatives écartées

- **Choix** : adresse S3 signée et confirmation, comme l'écran. — *Pourquoi* : les photos vont
  directement du PC vers le stockage, sans passer par la mémoire du serveur web au-delà du
  traitement existant, et on réutilise le service partagé.
  - **Écarté** : envoi multipart direct au serveur. *Raison* : 50 Mo × 8 envois en parallèle
    passeraient par Node, et ce serait un chemin de plus à maintenir.
- **Choix** : idempotence par empreinte **dans l'événement** (photo existante) **et** dans le
  ticket (élément). — *Pourquoi* : la reprise après coupure et les photos déjà envoyées par
  l'écran sont couvertes, et l'historique sans empreinte n'est simplement pas détecté.
  - **Écarté** : unicité en base `(mediaEventId, contentHash)`. *Raison* : l'écran autorise
    aujourd'hui de renvoyer la même photo, et la spec ne change pas ce parcours.
- **Choix** : empreinte du fichier **tel qu'envoyé**. — *Pourquoi* : le script la calcule sans
  rien décoder. L'image stockée est ré-encodée en JPEG, son empreinte changerait.
- **Choix** : script statique dans `public/`. — *Pourquoi* : il ne contient aucun secret, le
  proxy laisse passer les fichiers statiques, et il est téléchargeable avant toute connexion.
  - **Écarté** : script généré avec le ticket inclus. *Raison* : le ticket finirait écrit sur le
    disque, ce que la spec interdit.
- **Choix** : bilan d'audit écrit par la tâche cron à la fin du ticket. — *Pourquoi* : une ligne
  par import (qui, quel événement, combien), au lieu d'une ligne par photo qui inonderait
  l'historique.
- **Choix** : statut de l'événement médias inchangé. — *Pourquoi* : la galerie et les partages
  lisent le statut de la **photo** (`APPROVED`). L'écran ne change pas non plus ce statut à
  l'envoi.
- **Écarté** : outil MCP d'envoi de photos. *Raison* : les fichiers passeraient par la
  conversation (ADR-0035).

## Risques & points d'attention

- **Exposition du jeton dans la conversation** : elle est assumée (ADR-0035) et compensée par la
  durée de 6 h, la révocation, la réévaluation des droits et le lien avec la connexion.
- **Limiteur de débit en mémoire** : une seule instance, comme le reste de l'application.
- **Contrôle de contenu renforcé sur l'écran** : un GIF, un TIFF ou un HEIC renommé en `.jpg`,
  jusqu'ici accepté puis ré-encodé, sera refusé. C'est voulu (spec : « mêmes contrôles »), et ce
  sera signalé au CHANGELOG.
- **PowerShell 5.1** : encodage des corps (octets UTF-8 explicites), TLS 1.2, politique
  d'exécution (`-ExecutionPolicy Bypass` pour ce seul processus), fichiers marqués comme venant
  d'Internet (la commande utilise `-ExecutionPolicy Bypass`, et le guide mentionne
  `Unblock-File`).
- **CORS** : sans objet, puisque le PUT vient de PowerShell et non d'un navigateur.
- **Numérotation des ADR** : l'étude eLib (branche `chore/etude-integration-elib`) prévoyait un
  ADR-0035 pour le partage de catalogue. Il devient l'ADR-0036 quand il sera écrit.

## Stratégie de tests

Vitest, sur les conventions existantes (`prismaMock`, mocks de `@/lib/auth`, `@/modules/mcp`).

- **Gardes** : `canMedia*` équivalents aux `requireMedia*` (Admin, équipe Photos, Secrétaire,
  Communication, autre église). Les tests `auth-media-*` existants restent verts.
- **`storeEventPhoto`** :
  - photo `PENDING` (écran) et `APPROVED` avec `validatedBy` (import) ;
  - refus sur une empreinte différente, un format réel non accepté (GIF renommé) ou une taille
    réelle > 50 Mo ;
  - quarantaine supprimée dans tous les cas ;
  - nom normalisé en NFC.
- **Route `confirm` de l'écran** : elle délègue au service, son contrat est inchangé et les
  messages sont conservés.
- **Routes à jeton** :
  - en-tête absent, malformé ou dans l'adresse (ignoré) ;
  - ticket inconnu, expiré, épuisé, révoqué ;
  - auteur sans droit de validation (Secrétaire) ;
  - auteur retiré de l'église ou de l'équipe après l'ouverture ;
  - MCP coupé pour l'église, connexion révoquée ;
  - élément d'un autre ticket ;
  - débit dépassé ;
  - doublon dans l'événement, doublon dans le ticket, reprise d'un élément `RECEIVED` ;
  - quota (les doublons et les refus ne comptent pas).
- **Services de ticket** : jeton jamais stocké (seule l'empreinte l'est), états, révocation,
  maintenance (purge `RECEIVED`, bilan d'audit unique, suppression à 30 jours).
- **Actions MCP** :
  - disponibilité selon les prédicats ;
  - aperçu sans écriture ;
  - doublons d'événements, plafond de 20 ;
  - lien planning seulement s'il est fourni et de la même église ;
  - refus `CHANGED` si les données ont changé ;
  - ticket rendu une seule fois (absent de `media_import_status`) ;
  - Secrétaire refusé à l'ouverture ;
  - révocation par l'auteur ou l'Admin, refus pour un autre membre ;
  - labels présents (`actions.test.ts`).
- **Question de données `media.events`** : pagination, compteurs, refus sans droit.
- **Routes de session des tickets** : liste filtrée (auteur ou `media:manage`), révocation.
- **Exhaustivité** : `routes-exhaustivite.test.ts`, `openapi.test.ts`, cliquet des adresses.
- **Script** : il n'est pas testable dans Vitest. Un test statique vérifie qu'il est encodé en
  UTF-8 avec BOM, qu'il n'écrit pas la variable du ticket (aucune occurrence de
  `$ticket` passée à `Out-File`, `Add-Content`, `Write-Host` ou `Export-Csv`) et qu'il exige
  `-Appliquer` pour envoyer. La recette se fait à la main sous Windows (PowerShell 5.1 et 7),
  avec un dossier dont le nom contient des accents et un espace insécable.
