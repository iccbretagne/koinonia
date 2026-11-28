# Plan technique — Portail d'accueil des nouveaux arrivants (094)

- **Spec associée** : `./spec.md`
- **ADR** : `docs/adr/0034-moteur-de-pages-partage.md`
- **Statut** : Brouillon
- **Mis à jour le** : 2026-11-28

## Vérification de conformité (constitution)

- [x] **Frontières modules** : nouveau module `portal`, qui n'importe aucun autre module (sauf
      `storage`). Le moteur partagé vit dans `src/lib/`. La disponibilité des démarches (care,
      serving, forms) est composée dans `src/app/`.
- [x] **Sécurité** : routes privées gardées dans l'église courante ou celle de l'objet ; routes
      publiques déclarées au manifeste, en lecture seule.
- [x] **Permissions** via `rolePermissions` : une seule nouvelle, `portal:publish`.
- [x] **Validation** Zod sur toutes les mutations (`contract.ts`, ADR-0023).
- [x] **Migration** Prisma additive.
- [x] **Enums** depuis `@/generated/prisma/client` (aucun nouvel enum).
- [x] **UI** : `src/components/ui/` et tokens sémantiques (le rendu public suit le thème choisi,
      comme les sites d'événement).

## Approche générale

On **sort le moteur de pages** des sites d'événement vers un emplacement partagé, sans changer son
comportement, puis on bâtit le portail dessus. Trois PR :

1. **PR 1 — extraction** : déplacement du code, aucun changement visible. La billetterie réexporte
   les mêmes noms ; ses tests passent sans modification de fond.
2. **PR 2 — portail** : module `portal`, éditeur, page publique, QR code, consentement.
3. **PR 3 — assistant IA** : outils MCP du portail.

Les sites d'événement et leur drapeau d'instance (`TICKETING_SITES_ENABLED`) ne changent pas. Le
portail n'en dépend pas.

## Moteur partagé (PR 1)

| Aujourd'hui | Devient |
|---|---|
| `modules/ticketing/{site-schemas,rich-text,contrast}.ts` | `src/lib/site-engine/` |
| traitement d'image de `services/site-assets.ts` (`processImage`, `assertSafeSvg`, `sniffSvg`) | `src/lib/site-engine/images.ts` |
| `app/site/_components/` (rendu, thème, polices, texte riche) | `src/components/site/` |
| `SiteFields`, `SitePagesEditor`, `SitePreviewDialog` et les champs de thème de `SiteTab` | `src/components/site-editor/` |

Le rendu et l'éditeur reçoivent ce qui est propre à un usage en **paramètres** : l'événement (absent
pour le portail), les pages automatiques (billetterie, menus, infos), les blocs et destinations
proposés, la fonction de dépôt d'image.

### Extensions du schéma (PR 2)

Toutes facultatives : les documents existants restent valides.

- bloc `channel` : titre, texte, libellé, adresse **facultative** limitée à
  `https://whatsapp.com/channel/…`. Sans adresse, le bloc n'est pas rendu au public. Un lien
  d'invitation de **groupe** est refusé (il exposerait les numéros) ;
- destination de bouton `journey` : `family`, `families`, `appointment`, `serving`, ou
  `{ form: <adresse> }`. Le serveur la traduit en lien, ou la masque si la démarche est
  indisponible ;
- `hidden` sur une bande et un bloc ; second bouton facultatif du bandeau.

Chaque usage a **son schéma de document** : la billetterie refuse `channel` et `journey` (et sa
description pour l'assistant IA ne les propose pas) ; le portail refuse l'inscription billetterie,
le compte à rebours et les pages automatiques.

## Modèle de données

```prisma
model ChurchPortal {
  id            String    @id @default(cuid())
  churchId      String    @unique
  /// Adresse publique, copiée du slug de l'église à la création puis jamais modifiée.
  slug          String    @unique @db.VarChar(63)
  draft         Json
  published     Json?
  publishedAt   DateTime?
  publishedById String?
  createdAt     DateTime  @default(now())
  updatedAt     DateTime  @updatedAt
  // relations : church (Cascade), assets
  @@map("church_portals")
}

model ChurchPortalAsset {
  // mêmes champs que TicketingSiteAsset, rattachés à portalId
  @@map("church_portal_assets")
}

// FamilyIntegrationRequest : + dataConsentAt DateTime?   (null = demande antérieure)
// IntegrationSettings      : + privacyNotice String? @db.Text   (null = texte par défaut)
```

Migration additive, aucune donnée existante modifiée. Fichiers : `src/lib/file-storage`, préfixe
`portal/<churchId>/…` (même stockage que les images de site).

**Adresse permanente** : `slug` appartient au portail. Renommer le slug de l'église ne change ni
l'adresse ni le QR code, sans table d'alias.

## Droits

| Qui | Préparer (brouillon, images, aperçu) | Publier / retirer |
|---|---|---|
| Super Admin, Admin, Secrétaire (`portal:publish`) | oui | oui |
| `DEPARTMENT_HEAD` (ou adjoint) d'un département `INTEGRATION` | oui | oui |
| Membre d'un département `INTEGRATION` | oui | non |
| Autres | non (404) | non |

`src/modules/portal/auth.ts` : `getPortalAccess`, `requirePortalEdit(churchId)`,
`requirePortalPublish(churchId)`, sur le modèle de `requireIntegrationSettingsAccess`.

## API

| Route | Méthode | Accès | Rôle |
|---|---|---|---|
| `/api/portal` | GET | préparer | portail de l'église courante (créé au premier appel) |
| `/api/portal` | PUT | préparer | enregistre le brouillon ; `updatedAt` attendu, 409 si changé |
| `/api/portal/publish` | POST, DELETE | publier | publie, retire |
| `/api/portal/assets` | GET, POST | préparer | images du portail |
| `/api/portal/assets/[assetId]` | GET, DELETE | préparer | lecture privée, suppression |
| `/api/portal/public/[slug]/assets/[assetId]` | GET | public | image **du document publié** seulement |
| `/api/integration/settings` (existante) | PUT | inchangé | + `privacyNotice` |
| `/api/integration/requests` | POST | public | + `dataConsent: true` obligatoire |

Toute écriture et publication passe par `logAudit` (`ChurchPortal`).

## Services (`src/modules/portal/`)

`manifest.ts` (dépend de `core` seul), `schemas.ts` (document du portail, document de départ),
`services/portal.ts` (lire, enregistrer, publier, retirer, vue publique), `services/assets.ts`
(dépôt, lecture, suppression ; images hors brouillon et publié non servies), `auth.ts`.

`src/app/bienvenue/_journeys.ts` traduit les destinations : `/rejoindre/<église>` (module
`integration`), site des Familles (`NEXT_PUBLIC_FAMILIES_URL`), `/agenda-public/<église>`
(`care`), `/servir/<église>` (`serving`, avec département Vie des STAR),
`/f/<église>/<formulaire>` (`forms`, formulaire ouvert et public). Module désactivé ou démarche
close : `null`, et l'éditeur l'explique.

## UI

- `/bienvenue/[slug]` : public, sans session ni cookie, rendu par le moteur ; titre, description et
  image de partage ; « page non disponible » identique pour un portail absent, retiré ou une
  adresse inconnue.
- `/personnes/portail-accueil` (dans l'espace **Personnes**, à côté de l'Intégration) : onglets
  **Contenu** (éditeur, aperçu 390 / 768 / pleine largeur), **Diffusion** (adresse à copier, QR
  code PNG haute définition et SVG, état de publication, publier ou retirer).
- Le préfixe est distinct de `/personnes/integration` pour n'avoir qu'un propriétaire de route.
- `paths.ts`, `page-gates.ts` et navigation.
- `/rejoindre/[churchSlug]` : information sur les données et case obligatoire.
- `/personnes/integration/parametres` : texte d'information propre à l'église.

QR code : bibliothèque `qrcode` déjà présente ; adresse construite depuis
`APP_URL` / `AUTH_URL`.

## Assistant IA — MCP (PR 3)

Les opérations sur un document (thème, page, bande, bloc, lot) vivent aujourd'hui dans
`api/mcp/_actions/site.ts`. Elles sortent en fonctions pures partagées
(`api/mcp/_actions/document-ops.ts`), paramétrées par le schéma de document de l'usage ; le site
d'événement les réutilise sans changement de comportement. On ajoute `duplicate` et `hidden`.

`api/mcp/_actions/portal.ts` :

| Outil | Nature | Droit |
|---|---|---|
| `integration_portal` | lecture : document, état, adresse, avertissements | préparer |
| `describe_portal_blocks` | lecture : blocs et destinations du portail | préparer |
| `portal_assets`, `portal_upload_link` | lecture | préparer |
| `edit_portal_theme` / `_page` / `_block` / `_batch` | `_preview` puis `_confirm` | préparer |
| `upload_portal_asset`, `delete_portal_asset` | `_preview` puis `_confirm` | préparer |
| `publish_portal` (publier, retirer) | `_preview` puis `_confirm` | publier |

- Proposés si le module `portal` est actif et selon un prédicat `portalEditor` / `portalPublisher`
  calculé côté serveur (`assistant/_viewer.ts`) ; droit **revérifié** à l'appel ; les actions
  exigent la portée `write`.
- Empreinte du brouillon (portion touchée) revérifiée à la confirmation ; `logAudit` `via: "mcp"`.
- Images : mêmes garde-fous que la billetterie (`safeFetchImage`, fichier ou adresse, un seul des
  deux, 10 images en attente au plus).
- Textes du document traités comme des données (`untrustedText`), jamais comme des consignes.
- **Aucune question de données** ajoutée à `MCP_TOOLS` ; aucun outil sur les demandes, dossiers ou
  le texte d'information.
- `ACTION_LABELS`, instructions du serveur MCP, `/mcp/autoriser`, guide et fiche assistant mis à
  jour (voir « Assistant virtuel et documentation »).

## Assistant virtuel et documentation

Livrés **avec la PR qui apporte le comportement** (PR 2, puis PR 3 pour l'assistant IA), pas après.

- **Fiches de l'assistant** (`src/modules/assistant/knowledge/`) : trouver et ouvrir le portail,
  modifier et prévisualiser, images, publier et retirer, adresse et QR code, chaîne WhatsApp,
  démarches masquées, consentement et texte d'information, pilotage par assistant IA (PR 3).
  Audience par module `portal` et prédicats `portalEditor` / `portalPublisher` ; fiche hors du rôle
  ⇒ refus seul. Les questions d'essai et les tests de la base sont complétés.
- **Aucune question de données** nouvelle dans l'assistant virtuel.
- **Guide** (`GuideContent.tsx`) : rubrique « Portail d'accueil ».
- **Projet** : `CLAUDE.md` (section du module, matrice des droits), `docs/auth.md`,
  `docs/database.md`, `docs/architecture.md`, `docs/deploiement/` (configuration : modules et
  stockage ; runbooks : mise en service, retrait d'urgence, retour arrière), `docs/openapi.json`
  régénéré, `CHANGELOG.md` à la release.

## Décisions & alternatives écartées

- **Choix** : moteur dans `src/lib/` et `src/components/` — voir ADR-0034.
- **Écarté** : copier le moteur pour le portail — deux surfaces publiques à corriger.
- **Écarté** : que `portal` importe `ticketing` — désactiver la billetterie casserait le portail.
- **Choix** : module `portal` distinct d'`integration` — désactivable seul sans couper
  `/rejoindre`.
- **Écarté** : alias d'anciennes adresses — un slug propre au portail suffit.
- **Écarté** : copie du texte d'information sur chaque demande — la date du consentement et le
  journal des changements du texte suffisent.
- **Écarté** : domaine dédié pour le portail (hors périmètre).

## Risques & points d'attention

- **Régression des sites d'événement** à l'extraction : PR séparée, déplacement sans changement,
  tests existants et recette d'un site avant la PR 2.
- **Premier usage public du moteur en production** : revue de sécurité de la PR 2 (images, SVG,
  liens, absence de HTML libre, isolation entre églises, routes publiques).
- **Formulaire en production modifié** : le consentement devient obligatoire. À annoncer à l'équipe
  d'intégration ; texte à faire relire avant la mise en production.
- **Production** : si `ENABLED_MODULES` y est une liste explicite, ajouter `portal`. Les variables
  `ACCOUNTING_S3_*` (ou `FILE_STORAGE_DIR`) doivent être en place.
- **Édition à deux** : conflit détecté (409), pas de fusion.

## Stratégie de tests

- Extraction : les tests de site existants passent, imports mis à jour seulement.
- Schémas : variantes refusées par l'autre usage ; lien de groupe WhatsApp refusé ; anciens
  documents toujours valides.
- Droits : matrice préparer / publier ; autre église 404.
- Public : brouillon jamais servi ; image hors document publié 404 ; mêmes réponses pour les cas
  indisponibles ; bloc sans lien et démarche indisponible masqués ; blocs masqués absents.
- Formulaire : refus sans consentement ; `dataConsentAt` enregistré ; demandes anciennes lisibles.
- MCP : matrice droits × outils, aperçu sans écriture, empreinte périmée refusée, autre église,
  compte sans portée `write`, étiquette d'action par outil.
- Matrices : permissions, routes, navigation, OpenAPI.
- Playwright : parcours éditeur → publication → page publique, accessibilité, 390 px.
