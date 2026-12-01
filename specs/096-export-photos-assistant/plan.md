# Plan technique — Export de photos piloté par un assistant IA (096)

- **Spec associée** : `./spec.md`
- **ADR** : `docs/adr/0035-jeton-delegue-hors-session.md` (paragraphe « Export » ajouté)
- **Statut** : Validé
- **Mis à jour le** : 2026-12-01

## Vérification de conformité (constitution)

- [x] **Frontières modules** : tickets d'export et suivi dans `media`. Contrôle des droits de
      l'auteur composé dans `src/app`, factorisé avec l'import (`src/app/api/media/_tickets/`).
- [x] **Sécurité** : routes à jeton déclarées `public` avec `method: "POST"`. Elles valident le
      jeton `kme_` puis **réévaluent l'accès Galerie de l'auteur dans l'église de l'événement**
      (ADR-0035).
- [x] **Permissions** : aucune nouvelle permission. `requireMediaGalleryAccess` est déclinée en
      version booléenne à session.
- [x] **Validation Zod** (`contract.ts`, entrées MCP). **Migration** additive.
- [x] **Enums** depuis `@/generated/prisma/client`. **UI** : `src/components/ui/`.

## Approche générale

On reprend le modèle de la spec 095, à l'envers :
- un ticket `kme_` est ouvert par l'assistant en aperçu puis confirmation ;
- trois routes à jeton : `list`, `sign` et `done` ;
- un script PowerShell **distinct** (`koinonia-export-photos.ps1`) télécharge directement depuis
  S3 par des adresses GET signées de 5 min ;
- une section « Exports par l'assistant » est ajoutée sur la page de l'événement ;
- la maintenance passe par la tâche cron existante.

## Valeurs fixées

| Paramètre | Valeur |
|---|---|
| Durée de validité d'un ticket | 6 h (comme l'import) |
| Photos par ticket | 2 000 par défaut et au plus |
| Page de `list` | 200 photos |
| Adresse GET signée | 5 min |
| Débit | 600 appels par minute et par ticket, 1 200 par minute et par IP (mêmes limiteurs, préfixes distincts) |
| Suivi (noms de fichiers) | supprimé 30 jours après la fin du ticket |

## Modèle de données

**Tables distinctes plutôt qu'une table commune avec `kind`** :
- les éléments n'ont pas la même clé : empreinte du contenu reçu pour l'import, photo servie pour
  l'export ;
- leurs statuts n'ont pas la même machine d'état ;
- une table commune imposerait des colonnes nulles selon le sens, et des contraintes d'unicité
  impossibles à exprimer.

La séparation physique des tables, jointe à des préfixes distincts, garantit aussi qu'un jeton
d'un sens n'est **jamais trouvé** par l'autre : la recherche par empreinte se fait dans sa propre
table.

```prisma
enum MediaExportItemStatus {
  SIGNED   // adresse délivrée
  WRITTEN  // le script a écrit le fichier
  PRESENT  // déjà présent à l'identique dans le dossier
  ERROR    // échec signalé par le script (motif)
}

model MediaExportTicket {
  id, hash @unique Char(64), churchId, mediaEventId (Cascade), createdById, mcpGrantId?,
  maxFiles, expiresAt, revokedAt?, revokedById?, lastUsedAt?, summarizedAt?, createdAt
  @@index([mediaEventId]) @@index([churchId, expiresAt]) @@map("media_export_tickets")
}

model MediaExportItem {
  id, ticketId (Cascade), photoId, filename VarChar(255), status @default(SIGNED),
  reason VarChar(255)?, createdAt, updatedAt
  @@unique([ticketId, photoId]) @@index([status, createdAt]) @@map("media_export_items")
}
```

Le quota d'un ticket est le nombre de ses éléments. Signer de nouveau une photo déjà servie
(reprise) réutilise son élément et ne consomme pas le quota.

## Fichier servi : nom et vérification

L'original stocké est **ré-encodé en JPEG** (qualité 90) à l'envoi, comme pour l'écran. Le
fichier servi est donc toujours un JPEG :
- le nom proposé est `MediaPhoto.filename`, avec son extension remplacée par `.jpg` si elle en
  diffère (`.png` et `.webp` deviennent `.jpg`) ;
- `contentHash`, empreinte du fichier **envoyé** (spec 095), ne correspond pas au fichier
  stocké : on ne s'en sert pas pour vérifier.

À la place, `sign` fait un `HEAD` S3 et rend la **taille exacte** de l'objet. Le script vérifie
la taille reçue (et rejette le fichier si elle diffère), puis calcule le SHA-256 pour la reprise
locale.

**Reprise sans doublon, côté script** :
1. Le journal CSV `fichier;statut;motif;photoId;sha256` est relu. Si une photo y est déjà
   `écrite` ou `déjà présente` et que son fichier existe avec la même taille, le script ne la
   télécharge pas et la compte « déjà présente ».
2. Sans journal, si un fichier du même nom existe avec la même taille, le script télécharge la
   photo dans un fichier temporaire du dossier et compare les empreintes. Identique : il supprime
   le fichier temporaire et compte « déjà présente ». Différent : il écrit sous un nom suffixé
   `-2`, `-3`… Le script n'écrase jamais un fichier.
3. L'écriture se fait dans `nom.part`, puis par renommage atomique.

## API

### Socle commun (refactorisation de `src/app/api/media/import/_ticket.ts`)

`src/app/api/media/_tickets/authorize.ts` :

```ts
authorizeDelegatedTicket<T, K>({
  request, schema,
  pattern: RegExp,                          // ^Bearer (kmi_|kme_)[A-Za-z0-9_-]{43}$
  ratePrefix: "media-import" | "media-export",
  find(token): Promise<Ticket | null>,
  isClosed(ticket, now): "REVOKED" | "EXPIRED" | null,
  rights(session, churchId): Promise<boolean>,
  touch(ticketId, now),
})
```

L'ordre des contrôles est inchangé (ADR-0035) :
1. débit IP ;
2. format du Bearer ;
3. Zod ;
4. recherche par empreinte (401) ;
5. débit par ticket ;
6. état (403) ;
7. session de l'auteur, puis `rights`, `isMcpEnabled` et connexion non révoquée (403) ;
8. `touch`.

`_ticket.ts` de l'import devient un appel de ce socle, sans changement de comportement : les tests
existants restent verts.

### Garde booléenne

`canMediaGallery(session, churchId)` dans `src/lib/auth.ts` porte la même règle que
`requireMediaGalleryAccess` : Super Admin, rôle requis dans l'église, `media:view`, équipes,
Ministre médias, accès nominatif valide. `requireMediaGalleryAccess` est réécrite dessus, avec un
comportement identique (`grantOnly` conservé).

### Routes à jeton (module `media`, `routes.public`, `method: "POST"`)

| Endpoint | Entrée | Sortie |
|---|---|---|
| `/api/media/export/list` | `{ cursor? }` | `{ photos: [{ photoId, filename, size }], nextCursor? , total }` : photos `APPROVED` de l'événement, triées par `uploadedAt, id`. `filename` est le nom proposé (`.jpg`) et `size` la taille déclarée (indicative) |
| `/api/media/export/sign` | `{ photoId }` | `{ url, size, filename }`. Exige une photo de l'événement du ticket et `APPROVED` **à l'appel**, sinon 404 « Photo indisponible ». Ticket épuisé pour une nouvelle photo : 403 « Ticket épuisé » |
| `/api/media/export/done` | `{ photoId, status: "WRITTEN" \| "PRESENT" \| "ERROR", reason? }` | `{ ok: true }`. Seulement pour un élément de ce ticket |

### Routes de session (sous `/api/media-events`, déjà déclarées)

| Endpoint | Méthode | Accès |
|---|---|---|
| `/api/media-events/[id]/export-tickets` | GET | `canMediaGallery` dans l'église de l'événement. `media:manage` voit tous les tickets actifs, sinon seulement les siens. Sortie : `[{ id, author, createdAt, expiresAt, maxFiles, served, written, present, errors, state }]` |
| `/api/media-events/[id]/export-tickets/[ticketId]` | DELETE | auteur ou `media:manage` |

## Services (`src/modules/media/services/export-tickets.ts`)

Ils suivent la forme de l'import :
- création avec `kme_` + empreinte ;
- recherche, état, comptes ;
- `reserveExportItem(ticket, photo)` : transaction, quota sur les éléments distincts ;
- `markExportItem`, révocation, liste par événement, `exportStatus` ;
- `exportablePhotos(mediaEventId)` : compte et taille cumulée des photos `APPROVED` ;
- `runMediaExportMaintenance(now)` : bilan d'audit à la fin du ticket (`CREATE` sur
  `MediaEvent`, `details.kind: "photo-export"`, compteurs), puis purge des éléments à 30 jours.

La tâche cron `media-import-maintenance` appelle les deux maintenances. Sa clé reste inchangée,
et sa description dans l'exploitation est mise à jour.

Un helper storage `getObjectSize(key)` (`HeadObject`) est ajouté, et
`getSignedOriginalUrl`/`getSignedUrl` utilisent une expiration de 300 s.

## Assistant IA / MCP

- **Prédicat** `mediaPhotosExporter` = `canMediaGallery` (`types.ts` + `_viewer.ts`).
- **`media.events`** est enrichi d'« exportables : n », c'est-à-dire le nombre de photos
  `APPROVED`, déjà compté par statut.
- **Actions** (`_actions/media.ts`) :

| Outil | Genre | Effet |
|---|---|---|
| `media_export_ticket_preview` / `_confirm` | aperçu / confirmation | `{ mediaEventId, maxFiles? }`. L'aperçu donne l'événement, n photos, la taille estimée (somme des `size` en Mo), l'expiration et le rappel « les fichiers ne passent pas par la conversation ». Un événement sans photo validée est refusé. L'empreinte couvre `{eventId, n}`. La confirmation rend une fois le jeton, la commande et l'adresse `/outils/koinonia-export-photos.ps1` |
| `media_export_status` | lecture | `{ ticketId?, mediaEventId? }` : compteurs et état, sans jeton ni nom de fichier |
| `revoke_media_export_ticket_preview` / `_confirm` | aperçu / confirmation | auteur ou `media:manage` |

  Toutes ces actions ont leurs libellés dans `ACTION_LABELS` et passent par
  `withAuditContext({ via: "mcp" })`. L'ouverture et la révocation sont tracées par `logAudit`.

Commande rendue :
```powershell
$env:KOINONIA_TICKET = 'kme_…'
powershell -NoProfile -ExecutionPolicy Bypass -File .\koinonia-export-photos.ps1 `
  -Destination 'N:\…\AAAA-MM-JJ Événement\2_ORIGINAUX' -Koinonia 'https://…'
# puis, après la simulation : ajouter -Appliquer
```

## Script `public/outils/koinonia-export-photos.ps1`

Il suit les règles du script d'import : UTF-8 avec BOM, CRLF, PowerShell 5.1 et 7, TLS 1.2,
`-UseBasicParsing`, ticket lu dans `$env:KOINONIA_TICKET` ou par saisie masquée, `RunspacePool`
(`-Threads` 8), arrêt global sur 401 et 403, 3 nouvelles tentatives sur 429, 5xx et erreurs
réseau.

Il ne doit **jamais** combiner `Split-Path -LiteralPath` avec `-Parent` : ce piège a cassé
l'import sous 5.1.

- **Paramètres** : `-Destination` (obligatoire, créé s'il est absent, et seulement avec
  `-Appliquer`), `-Koinonia`, `-Threads`, `-Appliquer`, `-Journal` (par défaut
  `koinonia-export.csv` **dans** le dossier de destination).
- **Simulation** : `list` exige le ticket, puisque la liste vient du serveur. La simulation fait
  donc les appels de lecture (`list`), mais ni `sign` ni écriture. Elle affiche pour chaque photo
  le nom prévu, « déjà présente » ou « à écrire ».
- **Noms** : les caractères `<>:"/\|?*` et les caractères de contrôle sont remplacés par `_`.
  Les espaces et points finaux sont retirés. Les noms réservés (`CON`, `PRN`, `AUX`, `NUL`,
  `COM1-9`, `LPT1-9`) reçoivent un préfixe `_`. Le nom est normalisé en NFC. Une collision dans le
  lot ou avec un fichier différent donne `nom-2.jpg`, `nom-3.jpg`…, de façon déterministe (ordre
  de `list`).
- **Téléchargement** : `Invoke-WebRequest -OutFile <fichier>.part`, vérification de la taille,
  SHA-256, `Move-Item -LiteralPath`, puis `done`.
- **Journal** : CSV `fichier;statut;motif;photoId;sha256` (statuts : `écrite`, `déjà présente`,
  `erreur`), écrit au fil de l'eau, plus un bilan à l'écran.

## UI

`MediaEventDetail.tsx` reçoit une section « Exports par l'assistant », jumelle de
`ImportTicketsSection` (composant commun paramétré si cela reste simple). Elle comprend la liste,
la `StatusChip`, la révocation (`ConfirmModal`) et le lien du script. Elle est visible si un
ticket existe ou si `canExport` (`canMediaGallery`) est vrai, ce qui est calculé par la page
serveur.

## Documentation

- ADR-0035 : paragraphe « Export (spec 096) ».
- CLAUDE.md : sections mcp et médias.
- `docs/auth.md`, `docs/deploiement/exploitation.md` (tâche cron), `CHANGELOG.md` (dans
  `[v1.50.0]`, qui n'est pas encore publiée).
- Fiche assistant « Exporter des photos avec mon assistant IA » (`mediaPhotosExporter`) et guide
  utilisateur.
- `npm run openapi`.

## Décisions & alternatives écartées

- **Script distinct**, plutôt qu'un mode `-Export` : les paramètres diffèrent (`-Source` et
  `-Destination`), et la commande d'un bénévole doit être sans ambiguïté.
- **Tables distinctes**, plutôt qu'une table avec `kind` : voir « Modèle de données ».
- **Écarté : un zip côté serveur.** Il demanderait mémoire et temps serveur, et il est hors
  périmètre de la spec.
- **Écarté : vérifier avec `contentHash`.** Le stockage ré-encode le fichier, donc cette
  empreinte ne correspond pas. La vérification se fait sur la taille exacte de l'objet, suivie de
  l'empreinte locale pour la reprise.

## Risques

- Le premier passage sans journal sur un dossier déjà rempli re-télécharge les photos pour les
  comparer. C'est acceptable et rare, puisque le journal par défaut vit dans le dossier.
- Les adresses signées sont de 5 min : un fichier de 50 Mo sur une connexion très lente peut
  dépasser ce délai. Le script redemande alors une adresse (nouvelle tentative avec `sign`).

## Stratégie de tests

- `canMediaGallery` est équivalent à `requireMediaGalleryAccess` : rôles, équipes, Ministre
  médias, accès nominatif expiré ou valide, autre église.
- Le socle commun est couvert par les tests d'import existants (verts) et par de nouveaux tests
  d'export. Ils vérifient :
  - le refus d'un jeton `kmi_` sur l'export et d'un `kme_` sur l'import ;
  - 401 sans en-tête ;
  - ticket expiré ou révoqué ;
  - droits retirés ;
  - assistant coupé, connexion révoquée ;
  - débit.
- **Services** :
  - quota sur les photos distinctes, qui n'est pas consommé quand une photo est signée de
    nouveau ;
  - photo devenue non validée entre `list` et `sign` (404) ;
  - photo d'un autre événement (404) ;
  - `done` sur l'élément d'un autre ticket ;
  - maintenance (bilan unique, purge).
- **Actions MCP** :
  - audience ;
  - l'aperçu n'écrit rien ;
  - un événement sans photo validée est refusé ;
  - une empreinte périmée donne `CHANGED` ;
  - le jeton n'est rendu qu'une fois ;
  - le statut ne montre jamais le jeton ni de nom de fichier ;
  - les droits de révocation ;
  - les libellés.
- **Routes de session** : liste filtrée et révocation.
- **Script** : test statique (BOM, CRLF, pas de syntaxe propre à 7, ticket jamais écrit,
  `-Appliquer`, pas de `Split-Path -LiteralPath … -Parent`, `.part` puis renommage). Essai réel
  sous Windows PowerShell 5.1 via WSL (`/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe`).
