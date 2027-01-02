# CLAUDE.md — Koinonia

Contexte pour les agents IA travaillant sur ce projet.

## Projet

**Koinonia** est une application web de gestion opérationnelle pour églises : planning de
service, événements et comptes rendus, discipolat, demandes internes et communication, audio des
cultes, médias, salles, librairie, comptabilité et agenda pastoral.
Elle remplace une organisation éclatée entre groupes WhatsApp et tableaux Excel par une source de
vérité unique, avec un accès adapté à chaque rôle.
Conçue pour ICC Bretagne, adaptable à toute église structurée en ministères et départements.

- **Repository** : https://github.com/iccbretagne/koinonia
- **Version** : voir `package.json`
- **Licence** : Apache License 2.0

## Terminologie

- **STAR** (masculin) = **S**erviteur **T**ravaillant **A**ctivement pour le **R**oyaume — désigne un membre d'un département
- **Ministère** : groupe organisationnel (Louange, Accueil, Communication...)
- **Département** : sous-division d'un ministère (Choristes, Musiciens, Son...)
- **Statuts de service** : `EN_SERVICE`, `EN_SERVICE_DEBRIEF`, `INDISPONIBLE`, `REMPLACANT`

## Stack technique

| Technologie | Version | Rôle |
|---|---|---|
| Node.js | 22 | Runtime serveur |
| Next.js | 16 | Framework fullstack (App Router + Turbopack) |
| React | 19 | UI (Server Components + Client Components) |
| Tailwind CSS | 4 | Styles (PostCSS, `@theme` tokens) |
| NextAuth (Auth.js) | 5 beta | Authentification Google OAuth |
| Prisma | 7 | ORM (driver adapter MariaDB, ESM-only) |
| MariaDB | 10.11 | Base de données (Docker) |
| Zod | 3 | Validation des données côté API |
| TypeScript | 5 | Typage strict |

**Points d'attention** :
- Prisma 7 est ESM-only et requiert un driver adapter (`PrismaMariaDb` de `@prisma/adapter-mariadb`)
- Le client Prisma généré est dans `src/generated/prisma/` (plus `@prisma/client`)
- La datasource URL n'est plus dans `schema.prisma` mais dans `prisma.config.ts` (à la racine)
- NextAuth v5 beta : utiliser `auth()` et non `getServerSession()`
- Next.js 16 : `src/middleware.ts` renomme en `src/proxy.ts`, export `middleware` → `proxy`, runtime Node.js (pas Edge)

## Structure du projet

```
koinonia/
├── .github/
│   ├── workflows/ci.yml         # CI : typecheck + lint + lint:boundaries + tests + migrations
│   ├── workflows/release.yml    # Release a la demande : semantic-release (version calculee des commits, tag, GitHub Release)
│   └── dependabot.yml           # Mises a jour automatiques des dependances
├── prisma/
│   ├── schema.prisma            # Schema BDD (domaine + NextAuth)
│   └── seed.ts                  # Donnees initiales ICC Rennes
├── prisma.config.ts             # Config CLI Prisma 7 (datasource URL, generated client path)
├── .dependency-cruiser.cjs      # Regles de frontieres modules (enforced en CI)
├── src/
│   ├── core/                    # Infrastructure modulaire (framework-agnostic)
│   │   ├── module-registry.ts   # ModuleRegistry + defineModule()
│   │   ├── event-bus.ts         # EventBus<TEvents> typé, transaction-aware
│   │   ├── boot.ts              # boot() : charge et valide les modules actifs
│   │   └── permissions.ts       # buildRolePermissions(registry)
│   ├── modules/                 # Logique metier par domaine
│   │   ├── core/manifest.ts     # Manifeste : church:manage/settings, users:manage, access:manage/admins
│   │   ├── planning/
│   │   │   ├── manifest.ts      # Manifeste (sans dépendance runtime : testable isolément)
│   │   │   ├── index.ts         # API publique : re-exporte le manifeste + planningBus, executeRequest…
│   │   │   ├── bus.ts           # planningBus = EventBus<PlanningEvents>
│   │   │   ├── events.ts        # PlanningEvents type map
│   │   │   └── services/
│   │   │       └── request-executor.ts  # Executor demandes approuvees + emissions bus
│   │   ├── discipleship/manifest.ts # Manifeste : discipleship:view/manage/export
│   │   ├── assistant/           # Assistant de prise en main (spec 075) : fiches (knowledge/), moteur, questions à traiter
│   │   ├── campaigns/           # Campagnes de collecte (spec 090) : définition JSON, import, réponses, validation, exports
│   │   ├── portal/              # Portail d'accueil public (spec 094) : brouillon, publication, images
│   │   ├── finance-delegation/  # Pilotage financier délégué entre églises (spec 107, ADR-0040)
│   │   ├── bookshop/            # Librairie (spec 097, réintégration d'eLib) : droits, équipe LIBRAIRIE, accueil
│   │   └── audio/               # Publication (ADR-0007) + bibliotheque d'ecoute (spec 021)
│   │       ├── manifest.ts      # Manifeste : audio:listen/view/upload/review/manage
│   │       ├── services/        # Depot, sequences, publication, tokens, acces
│   │       └── worker/          # Process hors Next.js (runner + handlers probe/render)
│   ├── app/
│   │   ├── layout.tsx           # Root layout (Montserrat, metadata)
│   │   ├── page.tsx             # Page de connexion (Google OAuth)
│   │   ├── globals.css          # Tailwind v4 (@theme couleurs ICC)
│   │   ├── (auth)/              # Route group : pages authentifiees, une adresse par espace (spec 092, lot 4)
│   │   │   ├── layout.tsx       # Auth guard, header, sidebar, footer version
│   │   │   ├── accueil/         # Accueil « Aujourd'hui », commun a tous les roles
│   │   │   ├── planning/        # Mon planning ; departements/ (grille, statistiques), disponibilites/, remplacements/
│   │   │   ├── evenements/      # Calendrier de l'eglise (un seul ecran), [eventId], annonces/, gestion/,
│   │   │   │                    #   comptes-rendus/, service-accueil/, billetterie/, formulaires/, mes-inscriptions/
│   │   │   ├── demandes/        # Mes demandes, nouvelle/, [id]/, traitement/ (Secretariat), rendez-vous/, questionnaires/
│   │   │   ├── finances/        # demandes/ (compta), statistiques/, navette/, tresorerie/, regional/, dons/ ; racine = redirection
│   │   │   ├── medias/          # Accueil a cartes : photos/, visuels/, reseaux-sociaux/, galerie/, partages/,
│   │   │   │                    #   audio/ (onglets ecouter/production/parametres, spec 021)
│   │   │   ├── personnes/       # star/ (fiches STAR), discipolat/, integration/, candidatures/, mes-membres/
│   │   │   ├── pastoral/        # agenda/, planification/, suivi/ (RDV pastoral, nouveaux convertis)
│   │   │   ├── ressources/      # salles/, librairie/ (spec 097), offres/ (emploi)
│   │   │   ├── plateforme/      # Super Admin : eglises/, api/, app-icon/, assistant/, backups/, mcp/, site-domains/
│   │   │   ├── profile/         # Mon profil et ses sous-pages (notifications, assistants, candidature…)
│   │   │   ├── guide/           # Guide utilisateur par role
│   │   │   ├── messages/        # Messages de l'administration
│   │   │   └── admin/           # Administration de l'eglise (layout : requireAuth + requireChurchAccess)
│   │   │       ├── eglise/[churchId]/ # Parametres de l'eglise
│   │   │       ├── users/ access/ ministries/ departments/ (functions/) salles/ messages/
│   │   │       ├── pastoral-profiles/
│   │   │       └── audit-logs/  # Historique des modifications
│   │   │   # Anciennes adresses : redirection 307 par le proxy (src/lib/legacy-paths.ts, table fixe) ;
│   │   │   # toute adresse d'ecran se construit par src/lib/paths.ts (paths.*), jamais en dur.
│   │   └── api/                 # Route handlers (API REST), chacun avec son contract.ts (ADR-0023)
│   │       ├── auth/[...nextauth]/
│   │       ├── announcements/   # GET/POST + [id] GET/PATCH/DELETE
│   │       ├── requests/        # GET/POST + [id] GET/PATCH/DELETE (unifie)
│   │       ├── audio/           # services (depot, sequences, publish/unpublish, listen) + public/[token]
│   │       ├── churches/
│   │       ├── departments/
│   │       ├── discipleships/   # CRUD, attendance, stats, tree, export
│   │       ├── events/          # CRUD + [eventId]/report GET/PUT + reports/export
│   │       ├── member-user-links/
│   │       ├── member-link-requests/
│   │       ├── members/
│   │       ├── ministries/
│   │       ├── notifications/
│   │       └── users/           # CRUD + [userId]/roles POST/PATCH/DELETE
│   ├── components/
│   │   ├── AuthLayoutShell.tsx  # Coquille authentifiee : sidebar/rail, TopBar, BottomNav, MoreSheet, palette
│   │   ├── Sidebar.tsx          # Sidebar/rail desktop (espaces de src/lib/navigation.ts, repliable)
│   │   ├── TopBar.tsx           # Barre superieure : fil d'Ariane, recherche, notifications, menu compte
│   │   ├── BottomNav.tsx        # Barre du bas mobile (destinations du role + "Plus")
│   │   ├── MoreSheet.tsx        # Panneau "Plus" (BottomSheet) : tous les espaces accessibles
│   │   ├── CommandPalette.tsx   # Recherche ⌘K/Ctrl K (pages, STAR, evenements)
│   │   ├── NotificationBell.tsx # Cloche de notifications avec badge
│   │   ├── ChurchSwitcher.tsx   # Selecteur d'eglise (multi-tenant)
│   │   ├── PlanningGrid.tsx     # Grille planning interactive (auto-save)
│   │   ├── EventSelector.tsx    # Selecteur d'evenement
│   │   ├── MonthlyPlanningView.tsx
│   │   └── ui/                  # Composants UI reutilisables (tokens semantiques uniquement)
│   │       ├── Button.tsx
│   │       ├── Input.tsx / Select.tsx / Textarea.tsx / Field.tsx
│   │       ├── Modal.tsx / ConfirmModal.tsx / BottomSheet.tsx
│   │       ├── DataTable.tsx / CheckboxGroup.tsx / BulkActionBar.tsx
│   │       ├── IconButton.tsx / StatusChip.tsx / Alert.tsx / PageHeader.tsx
│   │       ├── Skeleton.tsx / EmptyState.tsx / Toast.tsx (useToast) / Tabs.tsx
│   │       ├── Menu.tsx / SegmentedControl.tsx / Switch.tsx / RadioGroup.tsx / FileInput.tsx
│   ├── generated/
│   │   └── prisma/              # Client Prisma genere (remplace @prisma/client)
│   ├── lib/
│   │   ├── prisma.ts            # Singleton Prisma (globalThis pattern, driver adapter PrismaMariaDb)
│   │   ├── auth.ts              # Config NextAuth + helpers (requireAuth, requireChurchPermission…)
│   │   ├── registry.ts          # Boot registry + rolePermissions pre-calcule
│   │   ├── api-utils.ts         # ApiError, successResponse, errorResponse
│   │   ├── audit.ts             # logAudit() — journal des actions
│   │   ├── rate-limit.ts        # Limiteur de debit par utilisateur
│   │   ├── openapi/             # Contrats de routes -> spec OpenAPI (contract.ts, document.ts, collect.ts)
│   │   ├── paths.ts             # Registre des adresses d'ecran (paths.*, SCREENS, SCREEN_META)
│   │   ├── legacy-paths.ts      # Table fixe ancienne -> nouvelle adresse (redirections 307, spec 092 lot 4)
│   └── proxy.ts                 # Middleware Next.js 16 (protection routes, runtime Node.js)
├── docs/                        # Documentation detaillee
│   └── adr/                     # Architecture Decision Records (decisions structurantes)
├── docker-compose.yml           # MariaDB locale
└── package.json
```

## Commandes

```bash
npm run dev              # Developpement (Turbopack)
npm run build            # Build de production (enchaine build:worker et build:scripts)
npm run build:scripts    # Bundle esbuild des scripts de runbook -> dist/*.mjs (ex. 092-rewrite-stored-paths)
npm run build:worker     # Bundle esbuild du worker audio -> dist/worker.mjs
npm run worker           # Worker audio en developpement (tsx, sources directes)
npm run start            # Serveur de production
npm run typecheck        # Verification TypeScript (tsc --noEmit)
npm run lint             # ESLint
npm run lint:boundaries  # Verification des frontieres modules (dependency-cruiser)
npm run test             # Tests unitaires (Vitest)
npm run test:watch       # Tests en mode watch
npm run test:coverage    # Tests avec rapport de couverture
npm run openapi          # Regenere docs/openapi.json depuis les contract.ts (ADR-0023)
npm run db:push          # Appliquer le schema Prisma
npm run db:seed          # Charger les donnees ICC Rennes
npm run db:migrate         # Creer une migration (dev)
npm run db:migrate:deploy  # Appliquer les migrations (production)
```

## Patterns et conventions

### API Route handlers

```typescript
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await requireAuth();           // ou requireCurrentChurchPermission("permission")
    const { id } = await params;   // TOUJOURS await params (Next.js 15)
    // ... logique metier + Prisma
    return successResponse(data);
  } catch (error) {
    return errorResponse(error);
  }
}
```

### Helpers d'authentification (`src/lib/auth.ts`)

- `requireAuth()` — vérifie la session, throw `UNAUTHORIZED`
- `requireChurchPermission(permission, churchId)` — vérifie une permission **dans une église
  précise**, `churchId` obligatoire (jamais optionnel — voir spec 024)
- `requireCurrentChurchPermission(permission)` — résout l'église courante puis vérifie la
  permission dedans ; remplaçant de choix pour une route qui n'agit pas sur un objet déjà
  identifié
- `requireSuperAdmin()` — action réservée à l'administration de la plateforme, jamais évaluée
  dans une église (Super Admin uniquement)
- `requirePlatformPermission(permission)` — permissions volontairement transverses aux églises
  (module emploi), liste blanche testée dans `auth-global-scopes.test.ts`
- `getUserDepartmentScope(session, churchId)` — retourne `{ scoped: false }` (admin) ou `{ scoped: true, departmentIds }` (roles limites)
- `requireDepartmentAccess(session, churchId, departmentId)` — jette `FORBIDDEN` si le
  département visé n'est pas dans le périmètre de l'appelant (`getUserDepartmentScope`). Un
  périmètre restreint **vide** (STAR) refuse tout, sans code spécifique à ce rôle — voir
  ADR-0009. À appeler juste après `requireChurchPermission`/`resolveChurchId` sur toute route
  qui adresse nominativement un `departmentId`/`deptId`
- `getUserMinistryScope(session, churchId)` — symétrique de `getUserDepartmentScope` pour le
  ministère : `{ scoped: false }` (Super Admin/Admin/Secrétaire) ou `{ scoped: true, ministryIds }`
  (Ministre, borné à `UserChurchRole.ministryId` de l'église courante)
- `resolveChurchId(type, resourceId)` — retrouve le `churchId` d'une ressource par son type et ID.
  Pour toute action portant sur un objet identifié, cette église fait autorité — jamais le
  contexte d'église affiché, qui peut être manipulé côté client

Les gardes propres à un module vivent **dans le module**, pas ici : `@/modules/audio/auth`
(`requireAudioAccess`, `requireAudioListenAccess`, `requireAudioUnpublishAccess`),
`@/modules/agenda/auth`, `@/modules/integration/auth`, `@/modules/care/auth`
(`requireCareQualify`, `getCareAccess`).

### Réponses API (`src/lib/api-utils.ts`)

- `successResponse(data, status?)` — JSON avec status 200 par défaut
- `errorResponse(error)` — gestion centralisée (ApiError, ZodError, Error generique)
- `throw new ApiError(statusCode, message)` — erreur métier

### Validation Zod

Les mutations (POST, PUT, PATCH) valident le body avec Zod. Le schéma est déclaré dans le
`contract.ts` voisin (ADR-0023, voir règle 15) et importé par la route :

```typescript
import { createSchema } from "./contract";
const data = createSchema.parse(await request.json());
```

### Server vs Client components

- **Server Components** (par défaut) : pages, layouts, chargement de données
- **Client Components** (`"use client"`) : interactions utilisateur, formulaires
- Les pages chargent les données côté serveur et les passent en props aux composants client

### Composants UI

Voir les composants existants dans `src/components/ui/` avant d'en créer de nouveaux : `Button`,
`Field` (Input/Select/Textarea), `Checkbox`/`CheckboxGroup`, `Modal`/`ConfirmModal`, `BottomSheet`,
`DataTable`, `BulkActionBar`, `Tabs`, ainsi que les ajouts de la refonte design system (spec 055) —
`IconButton`, `StatusChip`, `Alert`, `PageHeader`, `Skeleton`, `EmptyState`, `Toast`/`useToast`, et
ceux de la mise en conformité — `Menu` (actions « ⋯ », feuille du bas sur mobile), `SegmentedControl`
(changer la vue d'une page), `Switch` (réglage appliqué, `role="switch"`), `RadioGroup` (choix unique
dans un formulaire, `choiceChipClasses` pour les pastilles), `FileInput` (sélecteur de fichier en
bouton) et le mode état de `Tabs` (`value`/`onChange`/`idBase` + `TabPanel`, à côté du mode liens).
Tous sont écrits sur les tokens sémantiques (voir « Design system » ci-dessous), jamais sur une
couleur en dur.

### Notifications et préférences email (spec 053, ADR-0016)

Chaque notification appartient à un **domaine**, déclaré dans le manifeste du module qui l'émet
(`notificationDomains`, même mécanisme que `permissions`/`routes` — ADR-0011/0012) :

```ts
notificationDomains: [
  { key: "care", label: "Suivi pastoral", description: "...", defaultEmail: true, visibleWith: ["care:qualify", "care:view"] },
],
```

`notificationDomains` (`@/lib/registry`) agrège les domaines des modules actifs. `visibleWith`
absent = domaine toujours visible sur `/profile/notifications` ; sinon visible si l'utilisateur
détient une des permissions listées, ou a déjà reçu une notification de ce domaine (rattachage
historique).

**Ne jamais appeler `sendEmail` directement pour notifier un utilisateur ayant un compte** —
passer par les helpers de `src/lib/notifications.ts` :

```typescript
await createNotification(
  { userId, domain: "accounting", type: "ACCOUNTING_APPROVED", title, message, link },
  emailContent ? { email: emailContent } : undefined  // { subject, html }
);
// ou notifyUsers/notifyUsersWithRole/notifyDeptMembers pour plusieurs destinataires déjà identifiés
```

`domain` est **obligatoire** (ne compile pas sans lui). Ces helpers écrivent la notification
in-app puis, hors transaction (`tx` fourni ⇒ email jamais envoyé ici, à l'appelant d'invoquer
`dispatchUserEmails` lui-même une fois la transaction validée), délèguent l'envoi à
`dispatchUserEmails(userIds, domain, content)` : il applique la préférence utilisateur
(`resolveEmailPreference` — interrupteur général, puis préférence explicite du domaine, puis
`defaultEmail`), ajoute le pied de page « Vous recevez cet email parce que… » et avale/journalise
toute erreur SMTP. **Pas de contenu email fourni ne veut pas dire aucun email** : à défaut,
`buildGenericNotificationEmail` (`@/lib/email`) en construit un depuis `title`/`message`/`link` —
un gabarit dédié ne sert qu'à un contenu plus riche que celui déjà affiché dans l'app.

**Liste blanche** : un `sendEmail` direct reste légitime pour un destinataire **sans compte**
utilisateur (formulaire public, adresse institutionnelle configurée par l'église, profil
pastoral non lié) — jamais pour contourner la préférence d'un compte existant. Le domaine `jobs`
est indépendant du réglage détaillé existant (`JobNotificationSubscription.email`, alertes de
nouvelles offres) : les deux s'appliquent en cumul, sans fusion.

Page utilisateur : `/profile/notifications` (interrupteur général + une ligne par domaine
visible) ; API : `GET`/`PUT /api/notifications/preferences`.

**Notifications natives (Web Push, spec 068, ADR-0024)** : troisième canal, sans rien changer
aux sites d'appel. **La cloche est la source** : seule une ligne `Notification` existante part
sur les appareils (même titre, message et lien), livrée par `deliverPendingPush`
(`src/lib/push/deliver.ts`) — immédiatement après l'email dans `dispatchIfNoTx` (hors `tx` ;
`email: false` ne coupe pas le push), et en rattrapage par la tâche cron `push-delivery`
(`every-run`) pour les notifications créées en transaction. `Notification.pushedAt`, pris de
façon atomique, garantit un seul envoi. Préférences par domaine dans
`notification_push_preferences` (`*` = interrupteur général, domaine sans ligne = **activé**),
appareils dans `push_subscriptions` (un appareil = un compte, oublié à la déconnexion via le
cookie `koinonia-push-device`, supprimé sur `404`/`410`). Clés `VAPID_*` par environnement, lues
à l'exécution ; sans elles le canal est indisponible. Conséquence : une information **à pousser**
doit exister dans la cloche, et son texte ne doit rien contenir de plus que ce qu'un écran
verrouillé peut montrer (pas de détail pastoral ni de coordonnée bancaire).

**Seule exception à la préférence email** : `emailPolicy: "always"` des helpers, réservé aux
messages système **Urgent** (spec 071, [ADR-0025](docs/adr/0025-email-urgent-hors-preference.md)).
Tout autre usage exige un nouvel ADR.

## Design system (spec 055, ADR-0018)

L'interface passe par des **tokens sémantiques** (rôle, pas teinte) déclarés en variables CSS dans
`src/app/globals.css` et exposés à Tailwind v4 par `@theme inline` : `bg`, `surface`,
`surface-sunken`, `line`, `control-line`, `ink`/`ink-muted`/`ink-subtle`, `brand*`, `accent*`,
`success*`, `warning*`, `danger*`, `info*`, `focus`. Chaque token a une valeur claire et une valeur
sombre ; le thème suit `prefers-color-scheme`, surchargé par le choix Clair/Sombre/Système de
l'utilisateur dans « Mon profil » (stocké dans `localStorage` sous `koinonia-theme`, appliqué via
`data-theme` sur `<html>`, sans flash au chargement). Les quatre couleurs de la charte ICC
(`icc-violet` `#5E17EB`, `icc-jaune` `#FFEB05`, `icc-rouge` `#FF3131`, `icc-bleu` `#38B6FF`)
restent disponibles pour l'identité (logo, illustrations) — jamais pour du texte ou un contrôle
d'interface. Une règle ESLint (`eslint.config.mjs`, `no-restricted-syntax`) refuse les classes de
palette Tailwind brute (`gray-*`, `red-*`, `white`…) et les couleurs hexadécimales dans les
`className` de `src/**/*.{ts,tsx}` ; une exception réellement justifiée (graphiques, visionneuses
toujours sombres, couleur d'église, exports) se documente avec
`// eslint-disable-next-line no-restricted-syntax -- <raison>` au plus près.

Référence complète : `docs/design-system/` (charte, tokens, composants, tableau de conversion
`migration.md`) et `docs/adr/0018-tokens-semantiques-design-system.md`.

**Navigation** (`src/lib/navigation.ts`) : une seule définition des espaces (Accueil, Planning,
Agenda, Personnes, Demandes, Médias, Ressources, Administration), construite à partir des sections
déjà autorisées par `(auth)/layout.tsx` et partagée par la sidebar, la barre du bas, le panneau
« Plus », le fil d'Ariane et la palette de recherche (`⌘K`/`Ctrl K`) — ce module ne décide d'aucun
droit, il ne fait que regrouper ce que le layout a déjà autorisé.

**Installer l'application** (spec 070) : page publique `/installer` (hors `(auth)`, déclarée dans
`routes.public` du manifeste `core`), partageable avant la première connexion. La détection de
l'appareil est cliente et pure (`src/lib/install/detect.ts`, `installTarget`) ;
`beforeinstallprompt` est capté dès le root layout (`ServiceWorkerRegistration` →
`prompt-store.ts`) pour proposer l'installation native. Le menu du compte (`AccountActions`,
menu de l'avatar et panneau « Plus ») affiche une ligne **contextuelle** « Installer
l'application », absente une fois installée ; la carte d'Accueil se masque 30 jours par appareil
(`localStorage`).

**Interface 2.0** (spec 108, [ADR-0041](docs/adr/0041-interface-2-derriere-un-drapeau.md)) : seconde
présentation, **coupée par défaut** (`NEXT_PUBLIC_UX_V2` posé au build de la démo, ou `UX_V2=true`),
mêmes adresses, mêmes API, mêmes droits. Serveur : `isUxV2()` (`src/lib/ux-v2/server.ts`) ; client :
`useUx().v2` (`src/components/v2/UxContext.tsx`). Chacun revient à l'interface actuelle sur son
appareil (cookie `koinonia-ui`). `src/lib/ux-v2/` est pur : `buildResponsibilities` range les pages de
`buildSpaces` par responsabilité (une page nouvelle y reçoit un emplacement dans `PLACEMENTS`, sinon
celui de son espace), `buildIntents` les propose en « Je veux… », `bottomDestinationsV2` fait la barre
du bas. Ordre et blocs masqués : `home_layout_settings` (modèle par rôle par `church:settings`, puis
réglage de chacun, `/accueil/ajuster`), jamais un droit. Un écran modifié garde ses deux rendus tant
que l'ADR n'est pas close.

**Accueil** (`/accueil`, `TODAY_HREF` dans `navigation.ts`) : page d'accueil commune à tous les
rôles (« Aujourd'hui »), qui rassemble prochains services, événements à venir, demandes en attente
et raccourcis à partir des données et fonctions déjà existantes — aucune nouvelle route ni règle
métier. Raccourcis (spec 093) : `homeShortcuts` (`src/lib/home-shortcuts.ts`, pure), rôle principal puis autres rôles et
équipes, libellés de la navigation et de la palette, hors barre du bas et files non vides, six au plus.

## Rôles et permissions

Matrice complète (source : `buildRolePermissions` sur les manifestes `src/modules/*/index.ts`)
— voir [docs/auth.md](docs/auth.md#permissions) pour le détail intégral par module. Légende :
SA = Super Admin, Ad = Admin, Sec = Secrétaire, Min = Ministre, RD = Resp. département,
FD = Faiseur de Disciples, Rep = Reporter, STAR = STAR, RSP = Référent soins pastoraux,
Compt = Comptable.

| Permission | SA | Ad | Sec | Min | RD | FD | Rep | STAR | RSP | Compt |
|---|---|---|---|---|---|---|---|---|---|---|
| `planning:view` | x | x | x | x | x | | | x | | |
| `planning:edit` | x | x | | x | x | | | | | |
| `planning:department` | x | x | x | x | x | | | | | |
| `access:manage` | x | x | x | x | | | | | | |
| `access:admins` | x | x | | | | | | | | |
| `members:view` | x | x | x | x | x | | | | | |
| `members:manage` | x | x | | x | x | | | | | |
| `events:view` | x | x | x | x | x | | x | | | |
| `events:manage` | x | x | x | | | | | | | |
| `departments:view` | x | x | x | x | x | | | | | |
| `departments:manage` | x | x | | x | | | | | | |
| `absences:view` | x | x | x | x | x | | | | | |
| `absences:manage` | x | x | x | x | x | | | | | |
| `availability:settings` | x | x | x | | | | | | | |
| `church:manage` | x | | | | | | | | | |
| `church:settings` | x | x | | | | | | | | |
| `users:manage` | x | x | | | | | | | | |
| `integration:manage` | x | x | x | | | | | | | |
| `integration:delete` | x | x | | | | | | | | |
| `discipleship:view` | x | x | x | x | x | x | | | | |
| `discipleship:manage` | x | x | x | | | x | | | | |
| `discipleship:export` | x | x | x | | | | | | | |
| `reports:view` | x | x | x | | | | x | | | |
| `reports:edit` | x | x | x | | | | x | | | |
| `audio:listen` | x | x | x | x | x | x | x | x | x | x |
| `audio:view` | x | x | x | | | | | | | |
| `audio:upload` | x | x | x | | | | | | | |
| `audio:review` | x | x | | | | | | | | |
| `audio:manage` | x | x | | | | | | | | |
| `media:view` | x | x | x | | | | | | | |
| `media:upload` | x | x | x | | | | | | | |
| `media:review` | x | x | | | | | | | | |
| `media:manage` | x | x | | | | | | | | |
| `accounting:submit` | x | x | | x | x | | | | | |
| `accounting:view` | x | x | | x | x | | | | | x |
| `accounting:manage` | x | x | | | | | | | | x |
| `accounting:stats` | x | x | x | | | | | | | x |
| `giving:manage` | x | x | x | | | | | | | x |
| `messages:publish` | x | x | x | | | | | | | |
| `shuttle:manage` | x | x | | | | | | | | x |
| `treasury:manage` | x | x | | | | | | | | x |
| `treasury:reopen` | x | x | | | | | | | | |
| `ticketing:manage` | x | x | x | | | | | | | |
| `forms:manage` | x | x | x | | | | | | | |
| `campaigns:manage` | x | x | | | | | | | | |
| `portal:publish` | x | x | x | | | | | | | |
| `agenda:view` | x | x | x | | | | | | | |
| `agenda:manage` | x | x | x | | | | | | | |
| `care:qualify` | x | x | | | | | | | x | |
| `care:view` | x | x | x | | | | | | x | |
| `care:delete` | x | x | | | | | | | | |
| `rooms:view` | x | x | x | x | x | | | | | |
| `rooms:reserve` | x | x | x | x | x | | | | | |
| `rooms:manage` | x | x | | | | | | | | |
| `bookshop:view` | x | x | x | | | | | | | x |
| `bookshop:sell` | x | x | | | | | | | | |
| `bookshop:manage` | x | x | | | | | | | | |
| `bookshop:treasury` | x | x | | | | | | | | x |
| `bookshop:order` | x | x | x | | | | | | | |
| `serving:manage` | x | x | | | | | | | | |
| `jobs:view`/`post`/`seek`/`freelance` | x | x | x | x | x | x | x | x | x | x |
| `jobs:manage` | x | x | x | | | | | | | |

Le module `integration` déclare `integration:manage` (Super Admin, Admin, Secrétaire) : accès
complet aux dossiers d'accueil et « parcours » (coordonnées personnelles, export), résolu par
`requireIntegrationAccess()`/`requireIntegrationFullAccess()` (`src/modules/integration/auth.ts`),
qui accorde en plus un accès complet à tout membre d'un département de fonction
`INTEGRATION`/`MSDP`, et un accès restreint (à ses familles, sans export ni « parcours ») à un
berger/conseiller assigné. Depuis la spec 054 (issue #583), cette permission **remplace**
l'ancienne approximation par `members:manage`/`events:manage` : jusque-là, tout Ministre et tout
Resp. département y accédait quel que soit son département, alors que la documentation l'a
toujours réservé à l'administration et à l'équipe dédiée. Le réglage des délais de relance
(spec 051, `/personnes/integration/parametres`) passe par `requireIntegrationSettingsAccess()`, plus strict :
Super Admin, `integration:manage`, ou `DEPARTMENT_HEAD` d'un département `INTEGRATION`. Le module
`storage` est une infrastructure pure sans permission propre.

Le module `care` (spec 052, ADR-0015) porte les demandes de rendez-vous pastoral (ex-`agenda`) et
les suivis de nouveaux convertis MSDP (ex-`integration`). `requireCareQualify()`/`getCareAccess()`
(`src/modules/care/auth.ts`) résolvent `care:qualify`/`care:view` **uniquement** via
`rolePermissions` — contrairement à `requireIntegrationAccess()` ci-dessus, ils n'approximent
jamais un rôle par `members:manage`/`events:manage` (décision #583). Un accompagnant (profil
pastoral ou membre d'un département de fonction `MSDP`) sans `care:qualify`/`care:view` n'accède
qu'aux demandes dont il est l'accompagnant en charge, vérifié objet par objet.

Depuis le lot 2, l'affectation (validation, réaffectation) choisit entre deux populations
d'accompagnants — un profil pastoral ou un membre d'un département de fonction `MSDP`
(`AssigneeSelection`/`resolveAssignee`, `src/modules/care/services/assignee.ts`) — réservée à
`care:qualify`. Les étapes de suivi (fixer la date, renseigner le compte rendu, rendre au référent) sont
réservées à l'accompagnant **en charge**, et non plus à toute l'équipe MSDP comme au lot 1. Le
lot 3 ajoute `/pastoral/suivi/parametres` (délais de relance, `CareSettings`, `care:qualify`), les relances
elles-mêmes (`runCareRelances`, branchées au cron, bandeau « À relancer » dans `/pastoral/suivi`) et
`/pastoral/suivi/statistiques` (volumes par état/accompagnant/motif de rejet, reprise de la section MSDP retirée
de `/personnes/integration/stats` au lot 1, `care:view`) — sans introduire de permission supplémentaire.

**Carnet d'entretiens pastoraux** (spec 105, [ADR-0039](docs/adr/0039-chiffrement-notes-pastorales.md)) —
`/pastoral/suivi/entretiens`, **aucune permission** : personnes du carnet
(`pastoral_notebook_contacts`) et notes (`pastoral_notes`) appartiennent à leur **auteur**, seul
lecteur, **Super Admin compris** (seule donnée de Koinonia fermée au Super Admin) ; tout objet
d'autrui ⇒ 404. Tenir un carnet : profil pastoral lié au compte ou accompagnant possible (MSDP,
`isCompanionUser`, même règle que `isEligibleCompanion`) ; un ancien accompagnant garde ses notes
sans en ajouter (`getNotebookAccess`/`requireNotebookAccess`, `@/modules/care`). Nom, compte rendu
et sujets de prière **chiffrés** (AES-256-GCM, `services/notebook-crypto.ts`, clé
`PASTORAL_NOTES_KEY` sans repli, AAD = église, table, id, auteur, champ — id fixé par
l'application) ; date et type en clair. Export PDF individuel ou groupé (PDF unique ou ZIP, période),
transmission = **copie** rechiffrée chez un autre accompagnant, notifiée sans contenu. Journal
d'audit sans contenu ; jamais dans l'assistant ni le MCP. Toute future garde ou exportation
générique doit laisser ces tables de côté.

**Visibilité des départements** :
- Super Admin / Admin / Secrétaire : tous les départements de l'église (lecture globale)
- Ministre : départements du ministère assigné
- Responsable de département : départements assignés via `user_departments` (principal ou adjoint via `isDeputy`)

**Spécificités du Secrétaire** :
- Voit tous les départements de son église (même périmètre que Admin)
- Planning en lecture seule (pas de `planning:edit`)
- Membres en lecture seule dans l'admin (pas de `members:manage`) — mais valide les demandes
  d'accès et lie/délie un compte à une fiche STAR (`access:manage`, spec 054/#583 : ces deux
  gestes ne dépendent plus de `members:manage`)
- Gère les accès complets à l'accueil et aux parcours d'intégration (`integration:manage`)
- Peut réserver une salle (`rooms:reserve`, spec 054/#583)
- Accès complet aux comptes rendus (`reports:view` + `reports:edit`)
- Gestion complète du discipolat (`discipleship:manage` + `discipleship:export`) : créer/modifier/supprimer les relations, changer le FD et le premier FD
- Accès complet à l'agenda pastoral (`agenda:view` + `agenda:manage`)
- Voit les demandes de rendez-vous pastoral et les suivis de nouveaux convertis (`care:view`),
  mais ne les qualifie ni ne les affecte (`care:qualify`, réservée au Référent soins pastoraux)
- Voit les statistiques comptables (`accounting:stats`) mais ne traite pas les demandes de
  compta (`accounting:manage`, réservé au Comptable)

**Spécificités du Responsable de département** (spec 054/#583) :
- Gère ses fiches STAR (`members:manage`) dans son périmètre de responsabilité
  (`user_departments`) — y compris repérer et fusionner des doublons, mais seulement quand **les
  deux fiches** sont entièrement dans son périmètre (`isMemberFullyInScope`,
  `src/lib/member-scope.ts`) : une fiche partagée avec un autre département engagerait un autre
  responsable
- N'a **pas** `access:manage` : ne valide plus les demandes d'accès, ne lie/délie plus de compte
  à une fiche STAR, et n'attribue plus le rôle STAR en masse — ces trois gestes étaient jusque-là
  ouverts par `members:manage`, sans respecter son périmètre ni cette restriction ; ils relèvent
  désormais de l'administration de l'église et du Ministre de son ministère
- N'a pas non plus `integration:manage` : perd l'accès aux dossiers d'accueil et aux « parcours »
  hors de son département, sauf s'il appartient par ailleurs à l'équipe dédiée (fonction
  `INTEGRATION`/`MSDP`)

**Spécificités du STAR** (spec 031, issues #462/#463) :
- N'a pas `planning:department` : pas d'accès à `/planning/departements` (grille par département), ni aux
  routes API de département (tâches, consignes, membres, stats, planning mensuel/hebdomadaire)
- Conserve `planning:view` : « Mon planning » (vue macro personnelle), ses événements
  (`/evenements`) et l'auto-déclaration d'absences restent accessibles
- Aucun accès au module salles : ni `rooms:view` ni `rooms:reserve` — retirés totalement
- Conserve `audio:listen` (bibliothèque d'écoute, comme tous les rôles) et les permissions
  transverses du module emploi (`jobs:view`/`post`/`seek`/`freelance`, hors `jobs:manage`)
- `getUserDepartmentScope` renvoie systématiquement `{ scoped: true, departmentIds: [] }` pour
  ce rôle (aucun `user_departments`), ce qui produit la restriction totale de `requireDepartmentAccess`
  sans code spécifique — voir ADR-0009. Décision actée : la chaîne d'appartenance (`Member` →
  `member_departments`) n'est pas fusionnée avec le périmètre de responsabilité

**Exceptions de droits de la navigation par métier** (spec 092, lot 3 — matrice inchangée, détail
dans [docs/auth.md](docs/auth.md)) :
- « Mes demandes » (`/demandes`) : tout compte de l'église (`requireChurchAccess`), ses propres
  demandes seulement ; « Nouvelle demande » exige toujours `members:view`
- Demande de RDV pastoral (`/demandes/rendez-vous`, `POST /api/care/requests`) : tout compte de l'église,
  5 demandes par heure et par compte
- Lecture pastorale (`hasPastoralRead`, église de l'objet) des comptes rendus et des demandes
  comptables : lecture seule, sans écriture, ni téléchargement de pièce, ni export. La vue
  pastorale est un **filtre** de la navigation commune (`PASTORAL_VIEW_HREFS`) ; tableau pastoral
  sur `/accueil`, anciens `/pastoral/{events,reports,accounting}` redirigés

**Événements d'équipe** (spec 044, issue #522) : rendez-vous internes à un département
(répétition, réunion, formation), distincts des événements d'église (`TeamEvent`, table
`team_events`). Gérés via les permissions existantes `planning:department`/`planning:edit` +
`requireDepartmentAccess` — aucune permission propre. Visibles en lecture seule par les membres
du département dans « Mon planning » (`listTeamEventsForMember`), via un **périmètre
d'appartenance** volontairement distinct du périmètre de responsabilité ci-dessus — voir
[ADR-0013](docs/adr/0013-perimetre-appartenance-lecture-seule.md), qui formalise pourquoi ce
périmètre ne doit jamais être fusionné avec `getUserDepartmentScope`/`requireDepartmentAccess`
(ADR-0009).

**Spécificités du Référent soins pastoraux** (`PASTORAL_CARE_REFERENT`, ex-`AGENDA_QUALIFIER`
renommé spec 052) :
- Permissions propres : `care:qualify` (qualifie, affecte, rejette les demandes de rendez-vous
  pastoral et les suivis de nouveaux convertis) et `care:view`, sans accès à
  `agenda:view`/`agenda:manage` (vue hebdomadaire et planification, réservées au protocole)
- Conserve `audio:listen` et les permissions transverses du module emploi (`jobs:*`, hors
  `jobs:manage`)

**Spécificités du module dons** (spec 065) :
- `giving:manage` (Super Admin, Admin, Secrétaire, Comptable) ouvre `/finances/dons` : paramétrage de la
  page publique `/donner/<slug>` (sections activables, coordonnées bancaires, verset, adresse
  courte) et slide de projection `/finances/dons/slide` (QR code, PNG, plein écran)
- La page publique est sans connexion et ne montre que les sections activées ; une page
  désactivée, absente ou une église inconnue répondent le même « page non disponible »
- Intégrité : IBAN vérifié (longueur par pays, clé mod 97), liens en https uniquement ; toute
  modification est journalisée (`GivingPage`), et un changement de coordonnées de paiement ou une
  désactivation alerte la comptabilité (`church.accountingEmails`), à défaut les Admins (domaine
  de notification `giving`)
- Nom et logo de l'église (spec 066) : nom affiché ou masqué et taille (Petit, Moyen, Grand)
  réglés séparément pour la page et pour la slide ; un logo unique pour fond sombre (PNG/JPEG/WebP
  ≤ 2 Mo, réencodé en PNG, jamais de SVG) déposé dans `/finances/dons`, enregistré dès son dépôt et
  affiché par support selon son interrupteur. Déposer, remplacer ou retirer le logo est journalisé
  et alerte la comptabilité comme un changement d'IBAN ; le logo est servi par Koinonia
  (`/api/giving/public/<slug>/logo`, page active uniquement)
- Organisation de l'écran `/finances/dons` (spec 067) : bloc « Publication » en tête (pastille sur la
  version enregistrée, « Sera publiée / retirée à l'enregistrement » tant que le brouillon diffère),
  onglets « Page publique » / « Slide de projection » (`?support=slide`) qui pilotent formulaire et
  aperçu — l'aperçu de la slide réutilise la vraie scène via `toSlideProps`, seule traduction
  contenu → slide. Modifications non enregistrées signalées dans la barre collante, garde à la
  sortie (lien interne, fermeture, rechargement ; ni bouton « Précédent » ni palette ⌘K)

**Spécificités du module navette** (spec 073) — extension de la comptabilité, désactivable seule
(`ENABLED_MODULES`) :
- `shuttle:manage` (Super Admin, Admin, Comptable) : registre complet de la navette sous
  `/finances/navette` — solde de départ, abondements, correction ou suppression de n'importe
  quelle ligne à tout moment, signalements, cautions non restituées, seuil de solde bas, export
- **Équipe navette** = membres d'un département de fonction `NAVETTE` (fiche liée), ses
  responsables et adjoints (`user_departments`) et le Ministre de son ministère
  (`getShuttleAccess`, `@/modules/shuttle/auth`), quel que soit le rôle, STAR compris. Droits
  d'écriture énumérés (ADR-0014, règle 5) : déclarer dépenses, restitutions de caution et
  remboursements du loueur avec justificatif (photo ou document, type vérifié sur le contenu),
  gérer les locations, corriger ou supprimer **ses** lignes pendant 48 h, demander le
  remboursement de **ses** avances personnelles. Composer ce département est une décision de
  sécurité
- Déclaratif, sans approbation : registre à montants signés (`shuttle_entries`), solde et solde
  courant calculés à la lecture, suppression logique, historique par `logAudit` (avant/après).
  Toute mutation par l'équipe notifie la compta (domaine `shuttle` : Comptables, à défaut
  Admins) ; le franchissement du seuil de solde bas alerte aussi les responsables
- **Demander le justificatif** (spec 086) : `shuttle:manage` pose `receiptRequest*` sur une ligne
  (`PUT/DELETE …/entries/[id]/receipt-request`) ; l'auteur seul redépose alors son justificatif
  (`POST …/receipt`, `submitRequestedReceipt`) hors du délai de 48 h, sans toucher aux autres
  champs ; la compta est prévenue
- Liens avec `accounting` (via son index, jamais l'inverse) : note de frais créée depuis une ligne
  « avance personnelle » (`createLinkedExpenseReport`, justificatif copié, ouverte à l'auteur même
  STAR), avances de budget versées au département Navette **lues** comme entrées du registre, et
  notes de frais de la Navette hors registre ajoutables par la compta

**Spécificités du module librairie** (spec 097, lot 0 — réintégration d'eLib) — désactivable
(`ENABLED_MODULES`) :
- Entrée « Librairie » de l'espace Ressources (`/ressources/librairie`), accueil à cartes filtré
  par **capacités** (`getBookshopAccess`, `@/modules/bookshop/auth`) ; une seule carte ⇒
  redirection ; sans aucune capacité, ou pour un écran non autorisé ⇒ **404** (`notFound`),
  l'existence de la librairie n'est pas révélée. La carte et la garde de l'écran lisent la même
  table (`BOOKSHOP_SCREENS`)
- Permissions : `bookshop:view` (SA, Ad, Sec, Compt), `bookshop:sell` et `bookshop:manage` (SA,
  Ad), `bookshop:treasury` (SA, Ad, Compt), `bookshop:order` (SA, Ad, Sec)
- **Équipe librairie** = membres (fiche STAR liée) d'un département de fonction `LIBRAIRIE` et ses
  responsables/adjoints (`user_departments`), quel que soit le rôle, STAR compris (ADR-0014) :
  l'équipe consulte, vend et commande ; responsables et adjoints gèrent en plus et tiennent la trésorerie de la librairie (décision du 2026-12-04). **Le Ministre du
  ministère n'y gagne rien** (contrairement à la navette). Composer ce département est une
  décision de sécurité (accès à la caisse)
- Lot 1 (catalogue et stock) : le **catalogue** (livres, packs, couvertures, origines, boutiques
  d'éditeurs) est réservé à `bookshop:manage` (et aux responsables de l'équipe) ; l'équipe
  réceptionne, déclare des ajustements et fait l'inventaire (`sell`), qui attendent la relecture
  d'un responsable — ceux d'un responsable s'appliquent d'office. Les routes `/api/bookshop/*`
  passent par `requireBookshop(capacité, église)` : 404 sans aucune capacité, 403 si la capacité
  manque ; l'église qui fait foi est celle de l'objet. Recherche ISBN par `safeFetchJson` (garde
  SSRF), suggestions jamais enregistrées d'office
- Lot 3 (caisse) : **une session de caisse ouverte** par église (fond de caisse, événement
  facultatif) où chaque bénévole vend **sous son compte** (« Changer de vendeur » : QR lu par le
  téléphone du vendeur suivant, lot 8f, ou reconnexion Google). Une vente est **immuable** et idempotente (`idempotencyKey`) ; ses
  exemplaires sont pris par priorité d'origine puis réceptions les plus anciennes, sous verrou,
  avec la part due figée par allocation (`bookshop_sale_allocations`). Une erreur se corrige par
  un **avoir** : l'équipe dans la session ouverte, un responsable (`manage`) aussi sur une
  session passée. Clôture par l'équipe (écart d'espèces ⇒ motif), validation de la journée par
  un responsable
- Lot 4 (trésorerie et statistiques) : `bookshop:treasury` ouvre la **trésorerie de la
  librairie** — soldes espèces et Wero (ventes, écarts de clôture, apports, remises, reversements
  payés depuis la caisse), dû par origine (part figée des ventes − reversements), reversements,
  remises et apports (suppression logique journalisée), lien Metanoia par journée. Une remise
  « Remis sur » ou un reversement « Payé depuis » un compte de l'église y est **repris par
  lecture** (ADR-0027, catégories système `BOOKSHOP_IN`/`BOOKSHOP_OUT`, mois clôturé respecté
  via `src/app/api/bookshop/_treasury.ts`) ; les ventes ne le sont jamais. **Statistiques**
  (`view`) : CA net, par jour, livre, origine, moyen, typologie, stock dormant (90 jours),
  export XLSX et rapport A4 imprimé
- Lot 5 (réservations et vitrine) : l'équipe (`sell`) prend une **réservation** au comptoir (nom,
  email ou téléphone, livres) ; elle ne bloque **aucun stock** (l'écran signale « À commander »).
  « Disponible » prévient le client par email (`sendEmail` direct, sans compte) ; « Remettre à la
  caisse » ouvre la caisse avec le panier, et la vente (`reservationId`) passe la réservation
  « Remise » **dans sa transaction** (déjà close ⇒ 409). **Vitrine publique** `/librairie/<slug>`
  (`routes.public`, coupée par défaut, activée par `manage`) : catalogue actif, « disponible » ou
  « sur commande » sans quantité, réservation avec email, **consentement daté** obligatoire,
  Turnstile, 5 par heure et par IP ; vitrine coupée ou église inconnue : même « page non
  disponible ». L'équipe est prévenue (domaine `bookshop`) **sans le nom du client**, jamais
  journalisé non plus. Tâche cron `bookshop-reservations` : réservations closes depuis 365 jours
  anonymisées
- Lot 6 (scanner sur téléphone) : écran `scanner/` (`sell`), sans appairage d'appareil — le
  téléphone est connecté au compte du bénévole. Lecture caméra par `BarcodeDetector`, à défaut
  `@zxing/library` chargé à la demande (`src/lib/barcode-scanner.ts`). Trois modes : **Panier**
  (envoyé à la caisse et enregistré en base, `bookshop_baskets` ; la caisse l'interroge toutes les
  3 s et le **prend** par prise conditionnelle, une seule caisse ; plus proposé après 24 h, supprimé
  après 7 jours), **Stock** (par origine) et **Réception** (route du lot 1, relecture inchangée)
- Lot 7 (commandes entre églises, [ADR-0036](docs/adr/0036-commandes-entre-eglises.md), accepté) :
  la librairie fournisseur (`manage`) **partage son catalogue** avec une église invitée (octroi
  dirigé, journalisé, révocable, Admins de l'invitée prévenus) et règle un **seuil unique** de
  stock faible. L'invitée (`order` : Admin, Secrétaire, son équipe Librairie — sans librairie
  propre) lit le catalogue actif avec une disponibilité **indicative** (jamais de quantité,
  d'origine, de vente ni de trésorerie), sous la garde de **sa** église : aucun droit évalué chez
  le fournisseur. Elle compose par **sachets** (nom complet et téléphone **restent chez elle** ;
  le fournisseur ne lit que « Marie D. »), envoie, annule tant que ce n'est pas « Prête ». Routes
  propres à chaque côté (`/orders/[id]` invitée, `/orders/[id]/supply` fournisseur), église lue sur
  la commande. Reçue → En préparation (indisponibles) → Prête → **Remise = une vente** chez le
  fournisseur (`createOrderSale`, sans session ni règlement, `clientChurchId`) → Réglée (règlement
  ajouté, repris par la trésorerie de la librairie). Commandes closes anonymisées après 365 jours
- Lot 2 (reprise d'eLib) : script d'opérateur `scripts/097-import-elib.ts` (essai à blanc par
  défaut, `--apply`, `--switch --by <email>`, runbook `docs/deploiement/runbooks.md`). Chaque
  passage **remplace** toute la librairie de l'église dans une transaction puis compare eLib et
  Koinonia (stock par livre et origine, CA et dû par jour, reversements, nombres, arrondis) ;
  rapport Markdown/JSON. Tant que la bascule n'est pas prononcée (`bookshop_settings.importStatus
  = IMPORTING`), la librairie est en **mode reprise** : consultation seulement, toute écriture
  refusée en 409 (`assertBookshopWritable`, appelée par `limit` de `_shared.ts`), vitrine
  indisponible, bandeau sur les écrans. Bascule refusée si un contrôle est en écart ou si une
  anomalie bloquante subsiste (paiements incohérents…) ; un code-barres **partagé** par
  plusieurs livres (choix d'éditeur, comme dans eLib) est repris tel quel et seulement signalé ; après elle, la reprise est verrouillée.
  Vendeurs eLib sans compte gardés en prénom historique (`sellerName`, `openedByName`…)
  ; **aperçu de la vitrine** pour `manage` (coupée ou en reprise : bandeau, réservation
  désactivée, couvertures `private, no-store`, `canPreviewStorefront`) — le public garde « page non disponible »
- Lot 8a (ergonomie, deux vues) : **vue client** — la vitrine est une vraie librairie
  (recherche, rayons, « Disponibles seulement », Mosaïque/Liste mémorisé par appareil,
  `useStoredView`, fiche du livre avec résumé, éditeur et ISBN, réservation en colonne collante
  sur ordinateur et barre du bas sur téléphone ; jamais de quantité) ; **vue gestionnaire** — le
  catalogue en Tableau/Couvertures, filtres état/catégorie/complétude (`bookCompleteness`,
  `@/modules/bookshop/schemas`), stock et tri. Couverture commune `BookCover`
  (`src/components/bookshop/`). Navigation : onglets entre écrans (`BookshopNav`, même table
  `BOOKSHOP_SCREENS`, absents de l'accueil et de la caisse), lien « Librairie » de retour sur
  ordinateur, cartes décrites et « Voir la vitrine » sur l'accueil. Guide (`GuideContent`, catégorie Librairie, dont « Vitrine de la librairie ») et
  fiches de l'assistant (`knowledge/librairie.ts`, `KB-LIB*`) : audiences par **prédicats de
  capacité** (`bookshopView`/`Sell`/`Manage`/`Treasury`/`Order`, résolus par `getBookshopAccess`
  dans `_viewer.ts`) et **aucun refus** (`otherwise`), pour ne jamais révéler la librairie En mode reprise, aucun geste d'écriture n'est proposé
  (`writable` de `requireBookshopPage`, `BookshopModeProvider`/`WriteGate`). Harnais
  `e2e/librairie.spec.ts` (axe ordinateur et mobile)
- Lot 8b (tableau de bord, repris d'eLib) : la caisse note le **moment de service** (libellés déjà employés par l'église d'abord, `momentChoices`, retenu par
  appareil, `BookshopSale.moment`, `SERVICE_MOMENTS`), le genre Couple et les tranches d'eLib
  (`buyerAgeGroup` range les anciennes tranches chiffrées). `bookshopDashboard` (`view`, chargé par
  la page, aucune route) livre un jeu de faits **sans donnée nominative** ; filtres croisés,
  prévision (formules d'eLib), matrice « Data Studio » et export CSV sont calculés côté navigateur
  (`statistiques/_dashboard.ts`, pur, testé). Couleurs des graphiques : tokens `--series-1…8`
  (palette validée clair et sombre, couleur d'une origine = son rang), jamais pour du texte
- Lot 8c (retours de recette) : **lots de réception** (`bookshop_receipt_batches`, nom, origine,
  date, référence/lien https Metanoia, note ; `createReceiptBatch` en transaction, réceptions à
  `batchId`, livres et quantités figés, nom/note/lien modifiables par `PATCH
  /api/bookshop/receipt-batches/[id]`, `sell`/`manage`, église du lot) ; une réception au scanner
  reste « Sans lot ». La reprise d'eLib regroupe les réceptions par jour, origine et note
  (`receiptBatches`). **Ventes hors session lues par journée** (`outsideSessionDays`, aucune
  session fictive) avec le lien Metanoia du jour (`BookshopDailySync`, écrit par `treasury`).
  « Catégorie » s'affiche **Thème** (champ `category` inchangé ; reprise : « Standard »/« Pack »
  vidés, `bookTheme`). Vitrine : « Plus que N » quand `0 < stock ≤ minStock` (`fewLeftOf`), jamais
  la quantité au-dessus
- Lot 8d (accès) : carte **« Librairie » sur l'Accueil** (`BookshopHomeCard`,
  `bookshopHomeSummary`) — caisse pour l'équipe (`sell` + `team` ; un Admin hors équipe ne la
  voit qu'ouverte), puis réservations `PENDING` (`sell`), commandes à préparer, ajustements à
  relire et journées à valider (`manage`), chaque compte lu sous la capacité de son écran ; rien à
  montrer ⇒ pas de carte. Raccourci d'équipe `bookshop` (`home-shortcuts.ts`). Recherche ⌘K :
  `NavSpace.searchPages` (trouvées, jamais au menu) remplies par `visibleBookshopScreens`
  (`BOOKSHOP_SCREENS` filtrés), seulement si « Librairie » est au menu. Stock : `?onglet=ajustements`
- Lot 8e (série et tome) : champs `series`/`volume` du livre (fiche « Série », « Tome » ; « Tome 2 »
  rangé « 2 »), repris d'eLib dans leurs champs (la migration sépare les titres « — Tome N » et
  sous-titres « Série : X » des églises déjà reprises). Affichage commun `BookTitle`
  (`src/components/bookshop/`) : le titre se coupe, jamais la pastille du tome ; série en dessous.
  Textes (ventes, statistiques, exports, emails, commandes) : `bookFullTitle`. Recherche commune
  `bookMatches` (titre, série, « Tome N », auteur, éditeur, code ; sans accents) sur tous les
  écrans ; le **scanner** cherche aussi par titre ou série (livres sans code-barres). Caméra :
  l'en-tête `Permissions-Policy` du proxy doit autoriser `camera=(self)` (`docs/deploiement/serveur.md`)
- Lot 8f (profil, scanner, connexion rapide) : profil de l'acheteur noté **à l'encaissement
  seulement** (`BuyerFields`, pastilles), genre Femme/Homme (`COUPLE` gardé pour l'historique),
  **tranches d'âge communes** à la librairie et à l'intégration (`src/lib/age-bands.ts` : moins de
  18 ans, 18–35, 35–65, plus de 65 ans ; `AGE_RANGE_LABELS` de `@/modules/integration/schemas`,
  `CARE_AGE_RANGES` de `@/modules/care/schemas` pour la demande de rendez-vous pastoral).
  Scanner plein écran ; décodage zxing renforcé (`luminance`, `smoothAlong`, `rotate90`, réglages
  repassés à chaque `decode`). **Connexion rapide à la caisse** par QR
  ([ADR-0037](docs/adr/0037-connexion-rapide-caisse-qr.md)) : code de 2 min à usage unique
  (`bookshop_quick_logins`, empreintes seules), confirmé par le téléphone d'un vendeur de l'église
  du code, puis `replaceSession` (`src/lib/session-login.ts`) ouvre 12 h à son nom — seul autre
  créateur de session hors Auth.js avec la connexion de développement ; réservé à la caisse.
  Cette session porte `Session.scope = "TILL"` : `auth()` ne la rend que dans la librairie
  (`src/lib/till-session.ts`), sans prolongation.
  **Poste de caisse enregistré** (`bookshop_tills`, `manage`, Paramètres) : cookie `koinonia-till`
  longue durée ; lien de démarrage public `/caisse` qui, sans session et sur ce poste seulement,
  affiche le QR (`/api/bookshop/public/till-login`)
- Lot 0 : écrans d'attente gardés ; les lots suivants (catalogue, stock, caisse, trésorerie,
  réservations, vitrine, commandes entre églises — [ADR-0036](docs/adr/0036-commandes-entre-eglises.md),
  accepté) se greffent sans changer ces droits

**Spécificités du module trésorerie** (spec 076) — extension de la comptabilité, désactivable
seule (`ENABLED_MODULES`) :
- `treasury:manage` (Super Admin, Admin, Comptable) ouvre `/finances/tresorerie` : comptes de
  trésorerie (caisse, coffre, en ligne ; solde de départ daté, archivage), registre des entrées
  et sorties (montant positif + sens, solde après chaque ligne, calculé à la lecture en
  centimes), catégories et objets d'offrandes spéciales, collecte de culte (espèces par catégorie,
  chèques un par un, deux compteurs), remise au compte commun (bordereau, chèques cochés),
  transferts entre comptes (ni recette ni dépense), budget annuel, rapports, export. La
  Secrétaire n'y a **aucun** accès. Un profil pastoral de l'église la **consulte** (lecture seule,
  ni export ni justificatif, `pastoralOnly` de `requireTreasuryAccess`, décision du 2 janvier 2027). `treasury:reopen` (Super Admin, Admin) rouvre un mois
  clôturé, avec un motif journalisé
- **Mois clôturé** (`treasury_closures`) : aucune écriture datée de ce mois, y compris les
  reprises — `assertTreasuryDateOpen` est appelé par les routes de paiement et de navette
- **Reprises par lecture** ([ADR-0027](docs/adr/0027-reprise-par-lecture-entre-modules.md)) :
  `FinancialPayment.treasuryAccountId` (« Payé depuis » à la remise d'un paiement) et
  `ShuttleEntry.treasuryAccountId` (« Remis depuis » sur un abondement) sont posés et validés par
  la couche `src/app` ; le registre les **lit** (`listTreasuryPayments` de `accounting`, table
  `shuttle_entries` gardée par `registry.has("shuttle")`) en lecture seule. Idem pour la librairie (remises et reversements posés sur un compte, `registry.has("bookshop")`). `accounting` et
  `shuttle` n'importent jamais `treasury`. Le compte bancaire commun n'est pas suivi

**Pilotage financier délégué** (spec 107, [ADR-0040](docs/adr/0040-pilotage-financier-delegue.md)),
module `finance-delegation`, désactivable (`ENABLED_MODULES`), **aucune permission propre** :
- Une église **confie** ses comptes à une autre : l'Admin (`church:settings`) choisit les droits et
  obtient un code à usage unique (24 h, empreinte seule) que l'Admin de l'église qui pilote accepte
  en désignant des personnes ou `allAccountants` (rôle Comptable) ; ou le Super Admin met en place
  directement (`/api/finance-delegations/direct`). Une délégation vivante par église (`liveKey`),
  révocable des deux côtés, tous les Admins prévenus, journal des deux côtés
- **Droit effectif** relu en base à chaque requête (`listSteeredChurches`) : délégation active ∧
  droit confié et déclaré (`delegableCapabilities` des manifestes) ∧ personne désignée ∧ même
  permission tenue **par un rôle** dans l'église qui pilote. Non transitif. Jamais délégables :
  `treasury:reopen`, dons, trésorerie de la librairie, `accounting:submit`, rôles, paramètres
- Gardes : `requireAccountingAccess`/`getAccountingPermissions` (`@/modules/accounting`), `requireTreasuryAccess(église,
  "read"|"write"|"close")` (écriture par défaut), `requireShuttleRead/Access/Manager`, toutes par
  `@/lib/finance-access` (échec fermé ; aucun module n'importe `finance-delegation`).
  **Jamais** `requireChurchPermission` pour `accounting:view/stats/manage` (`accounting-guard.test.ts`)
- **Église affichée** : tout écran ou route Finances lit `getFinanceContext` / `requireFinanceChurchId`,
  jamais `getCurrentChurchId` ; cookie `koinonia-finance-church` sans droit propre, en-tête
  `x-finance-church` des écritures (`financeHeaders()`), écart ⇒ **412**. Objet identifié :
  `financeChurchFor` (l'église de l'objet). `/finances/dons` et « Nouvelle demande » restent dans
  l'église courante (`SteeringNotice`). `/finances/regional` : une carte par église, **jamais de somme**
- `logAudit` ajoute `via: "delegation"` et l'église d'origine. Ni l'assistant ni le MCP ne voient la
  délégation (`getShuttleAccess` reste pur)

**Spécificités du module assistant** (spec 075, [ADR-0028](docs/adr/0028-assistant-moteur-interchangeable.md))
— désactivable (`ENABLED_MODULES`), **aucune permission propre** :
- Tout compte connecté de l'église courante pose ses questions (`/api/assistant/ask`, 30 par
  minute) si l'assistant est actif : module, instance (`assistant_settings`, Super Admin) et
  église non coupée (`assistant_church_settings`, `church:settings`). Sinon 404 et aucune bulle
  (`AssistantLauncher`, en bas à droite, au-dessus de la barre du bas et des barres marquées
  `data-k-bottom-bar`) ; le guide reste dans le menu du compte
- Les fiches sont filtrées **avant** classement par module actif et par audience (rôles,
  permissions, prédicats — `linkedStar`, `shuttleTeam`, `ticketing`… — calculés côté serveur par
  `src/app/api/assistant/_viewer.ts`) ; une fiche hors du rôle ne peut donner que son refus, sans
  donnée
- Questions de données : composées dans `src/app/api/assistant/_data-questions.ts`, elles relisent
  les chargeurs et règles de périmètre des écrans (`loadMyPlanning`, `getUserDepartmentScope`,
  `resolveRequestQueueAccess`, `getShuttleAccess`…) et revérifient le droit de l'écran ; jamais de
  coordonnée d'autrui ni de donnée `care` (texte libre passé par `anonymize`)
- Administration de la base (`/plateforme/assistant`, `/api/assistant/admin/*`, `/api/assistant/settings`) :
  `requireSuperAdmin()` — la base et les questions remontées sont d'instance, sans compte ni église

**Spécificités du module mcp** (spec 081, [ADR-0029](docs/adr/0029-serveur-autorisation-oauth-mcp.md))
— connexion des assistants IA des membres, lecture et actions confirmées selon les droits, désactivable (`ENABLED_MODULES`),
**aucune permission propre** :
- Koinonia est **serveur d'autorisation OAuth 2.1** pour son seul serveur MCP
  (`/api/mcp/server`, transport Streamable HTTP sans état, `@modelcontextprotocol/sdk`) :
  découverte `/.well-known/*`, enregistrement dynamique, code + PKCE S256, jetons opaques
  (empreinte SHA-256 seule en base), refresh 90 jours avec rotation, rejeu ⇒ connexion révoquée.
  Ces jetons n'ouvrent aucune autre route
- Une connexion = un compte + **une** église (`mcp_grants`), choisie sur `/mcp/autoriser` ;
  à chaque appel : fonction active (instance `mcp_settings` par le Super Admin, église
  `mcp_church_settings` par `church:settings`, **coupée par défaut**), compte toujours membre,
  session reconstruite par `buildSessionForUser` (`src/lib/auth.ts`, même code que NextAuth)
- Outils = **questions de données de l'assistant** (`src/app/api/assistant/_data/*`), filtrés par
  la liste blanche `MCP_TOOLS` (`src/app/api/mcp/_tools.ts` : jamais `treasury.*`, jamais `care`)
  et par l'audience des fiches ; refus = même réponse qu'une absence ; `guide_search` en plus.
  Toute nouvelle question n'entre côté MCP que par cette liste blanche. Une question renvoie sa
  liste **complète** (`boundedAnswer` nettoie les libellés, ne coupe pas) : la bulle de
  l'assistant borne à 8 lignes (`dataRunner`), le serveur MCP pagine (`limit` ≤ 100, `offset`,
  `total` et `nextOffset` toujours rendus). Ces outils sont en lecture seule
- **Actions confirmées** (lots 2 et 3, `src/app/api/mcp/_actions/`) : seulement si la personne a
  coché la case sur `/mcp/autoriser` (portée `write`, `canWrite`), et chacune selon le droit de
  l'écran (`available(viewer)`, revérifié à l'appel). Lot 2 (fiche STAR liée, jamais un tiers) :
  déclarer une absence et répondre à une demande de disponibilité, chacune en deux
  appels : `…_preview` (ne modifie rien, jeton `kmx_` 5 min à usage unique dans
  `mcp_confirmations`, lié à la connexion et à l'action, résumé figé) puis `…_confirm` (droits
  revérifiés, services de `planning`, `logAudit` `via: "mcp"`). Les instructions du serveur
  exigent l'accord explicite de la personne entre les deux. `draft_request` n'écrit rien : lien
  vers `/demandes/nouvelle` prérempli par l'adresse (`src/lib/request-prefill.ts`, texte et
  dates seulement), proposé avec `members:view`. Lot 3a (`planning:edit` + périmètre) :
  lectures `planning_eventsToStaff`/`planning_candidates` (identifiants, état de la grille,
  services sur 60 jours, sans coordonnée), remplir, recopier, relancer, consignes, et tâches du
  département : lecture `planning_tasks` (`planning:department`) et `assign_tasks` (STAR en
  service seulement, service `task-assignment.service.ts` du module planning). Le code
  métier de l'écran est **partagé** : `_core.ts` à côté de la route (`savePlanning`,
  `duplicatePlanning`, `saveNotice`), appelé par la route et par l'assistant — une règle ne
  s'écrit qu'une fois. Une **empreinte** (`fingerprint`) de l'état lu à l'aperçu est revérifiée
  à la confirmation : données changées ⇒ refus. Lot 3b : pour un STAR du périmètre, absence
  (`absences:manage`, `declareAbsenceFor`) et réponse de disponibilité (`planning:edit`,
  `answerFor`), lecture `stars_inScope` ; compte rendu complet (`reports:edit` ou
  `events:manage`, `saveReport`, rubriques non fournies gardées) : lecture `report_form`,
  sections d'office (départements de l'événement), sections libres, renommage, suppression,
  statistiques fusionnées clé par clé et limitées à celles de l'écran (`REPORT_STAT_FIELDS`,
  `@/lib/report-stats`, partagé avec la page de saisie). Le contrôle de permission est
  **injecté** dans le code partagé (`requireChurchPermission` pour l'écran, variante à session
  pour l'assistant), ce qui garde les routes et leurs tests inchangés. Lot 3c : créer 1 à 12
  événements datés (`events:manage`, `createEvent` + `addEventDepartment`, heure de Paris via
  `parisDateTime`, doublons signalés), salles libres (`rooms_available`) et réservation
  (`rooms:reserve`, `reserveRoom`, salle prise entre-temps ⇒ 409 de l'écran). Spec 082 :
  lectures `serving_myInterviews`/`serving_toPlan`/`serving_freeSlots` et action
  `create_interview_slots` (équipe Vie des STAR, `serving:manage`), règles de l'écran partagées
  par `planSlots`/`createSlots` (`@/modules/serving`)
- **Import et export de photos** (specs 095, 096, [ADR-0035](docs/adr/0035-jeton-delegue-hors-session.md),
  `_actions/media.ts`, module `media`) : lectures `media.events` (assistant) / `media_events` (MCP, prédicat
  `mediaPhotosViewer`) et `media_import_status` ; actions en aperçu puis confirmation
  `create_media_events_*` (événements médias, lien facultatif au calendrier) et `media_import_ticket_*`
  (prédicat `mediaPhotosImporter` : dépôt **et** validation des photos), `revoke_media_import_ticket_*`.
  Les fichiers ne transitent **jamais** par la conversation : la confirmation rend **une fois** un ticket
  `kmi_` (6 h, 2 000 photos au plus, un événement, empreinte SHA-256 seule en base) que le script
  `public/outils/koinonia-import-photos.ps1` (simulation par défaut, `-Appliquer`) présente en
  `Authorization: Bearer` aux routes `/api/media/import/{sign,confirm}` (publiques en `POST`, sans
  session ; débit limité). Droits de l'auteur (dépôt + validation, église de l'événement) et
  connexion émettrice **réévalués à chaque appel** ; ticket révocable par son auteur et par
  `media:manage`. Tâche cron `media-import-maintenance` (horaire : expiration et purge). **Export**
  (spec 096, symétrique) : lecture `media.events` enrichie des photos exportables, `media_export_status`,
  actions `media_export_ticket_*` et `revoke_media_export_ticket_*` (prédicat `mediaPhotosExporter` =
  accès Galerie, `canMediaGallery`) ; ticket `kme_` sur ses propres tables (jamais accepté à l'import,
  ni l'inverse), 6 h, 2 000 photos **distinctes**, routes `/api/media/export/{list,sign,done}`, adresses
  signées de 5 min, script `public/outils/koinonia-export-photos.ps1` (`-Destination`, simulation puis
  `-Appliquer`, reprise par journal). Socle commun `authorizeDelegatedTicket`
  (`src/app/api/media/_tickets/authorize.ts`)
- Journal sans contenu (`mcp_calls`), 60 appels/min/compte ; révocation par la personne
  (`/profile/assistants`) ou l'Admin d'église ; purge quotidienne (`mcp-maintenance`)

**Accueil et suivi à deux pistes** (spec 100) : la fiche d'une personne est le dossier d'accueil
(`/personnes/integration/dossiers/[id]`), avec `integrationTrack` (piste Intégration ouverte ; un
nouveau converti déjà connu n'a que la piste MSDP) et le suivi `MsdpFollowUp` lié. Droits de lecture
par piste calculés par `ficheRights` (`dossiers/[id]/fiche-rights.ts`, pur, testé) : MSDP en détail
pour l'équipe MSDP (`isMsdpTeamMember`), `care:view` et l'accompagnant ; « pris en charge » seulement
pour l'équipe d'intégration ; nom du référent pour le berger, étapes et formations s'il les lui ouvre
(`sharedWithBergerAt`, jamais les notes). La page `/pastoral/suivi/convertis/[id]` redirige vers la
fiche (`?piste=msdp`). Étape « familles comprises » = horodatage `familiesExplainedAt` (action
`explain`, sans statut). **Accueil du dimanche** (`/personnes/integration/accueil`,
`getWelcomeAccess`) : comptage écrit dans la section Intégration du compte rendu de l'événement du
jour à CR attendu (`setIntegrationCount`, clé par clé sous verrou). **Formulaire par étapes**
(`/rejoindre/<slug>`) : brouillons `integration_form_drafts` (secret du navigateur, empreinte seule,
jamais l'appel au salut), nettoyés après 7 jours (cron `integration-drafts`). Nouveaux convertis
(`/personnes/integration/convertis`, saisie rapide `…/nouveau` avec rattachement), supervision
(`…/supervision`). **Suivi des arrivants** (`/personnes/integration/suivi`, ex-« Parcours », spec 102) :
jalons **paramétrables par église** (`journey_milestones`, `journey_milestone_steps`, réglés dans
`/personnes/integration/parametres` par `requireIntegrationSettingsAccess`, `PUT
/api/integration/journey-milestones`) — simples ou à étapes, seuil `minSteps` (nul = toutes),
équipes qui cochent (`editors` : `INTEGRATION`, `FORMATION`, `MSDP`, `REFERENT` ; `integration:manage`
coche tout). Coches dans `journey_progress` (une ligne par jalon simple ou étape, `PUT
/api/integration/parcours/[id]/progress`, `getJourneyRoles` + référent), états calculés par
`milestoneState` (`@/modules/integration/schemas`, pur) ; un jalon ou une étape déjà coché
s'**archive**, jamais supprimé (409). Statistiques par jalon et cohortes (`journeyStats`). Les
anciennes colonnes de `person_journeys` ne sont plus écrites (suppression à une version ultérieure).

**Prise de contact d'accueil** (spec 094, `/rejoindre/<église>`) : information sur les données (texte simple de
l'église ou texte par défaut, 24 mois) et **consentement obligatoire** daté (`dataConsentAt`). Si l'Admin active le
choix de l'intention (`IntegrationSettings.intentionChoiceEnabled`, coupé par défaut), `DISCOVER`/`ACCOMPANY` ne
collectent ni adresse ni géocodage et ne suggèrent aucune famille ; ces demandes passent `SUBMITTED` → `CONTACTED`
(équipe) → `ACCOMPANIED` (`complete`), jamais relancées ; `null`/`JOIN_FAMILY` : machine à états inchangée.

**Spécificités du module billetterie** (spec 074) — désactivable (`ENABLED_MODULES`) :
- `ticketing:manage` (Super Admin, Admin, Secrétaire) ouvre `/evenements/billetterie` et la création
  d'événements ; son détenteur est **organisateur implicite** de tous les événements de son
  église
- **Rôles d'événement** (`ticketing_event_roles`) : Organisateur, Trésorier, Accueil / sécurité,
  Restauration, Observateur, cumulables, attribués à n'importe quel compte de l'église (STAR
  compris) et éteints à la clôture. Ce sont des **données** vérifiées objet par objet
  (`getEventAccess`/`requireEventAction`, `@/modules/ticketing/auth`, matrice `EVENT_ACTIONS`) ;
  l'église qui fait foi est celle de l'événement (autre église : 404). L'accueil ne reçoit jamais
  l'email, le téléphone du contact ni les montants d'option d'une réservation (le prix
  catalogue des options, affiché avec l'événement, lui reste visible — décision du 2026-11-28) ; la restauration compose le menu
  (plats, allergènes, stock, fermeture) mais pas le prix ni les règles de l'option
- **Public sans compte** (`routes.public`) : `/inscription/<église>/<événement>` (Turnstile, débit
  limité), `/reservation/<jeton>` (gestion), `/billet/<jeton>` (ce billet seul). Jetons dérivés
  (HMAC de `TICKETING_TOKEN_SECRET`, à défaut `AUTH_SECRET`), seule leur **empreinte** SHA-256
  est stockée ; QR : billet = URL, réservation `KOINONIA-RESA:`, badge `KOINONIA-BADGE:`,
  étiquette `KOINONIA-REPAS:` (jamais accepté au contrôle d'entrée)
- Options : un **groupe au choix unique** (`choiceGroup`, libellé libre) n'autorise qu'une de ses
  options par participant ou par réservation, règle tenue par `planSelections` ; les options d'un
  groupe ont la même portée
- **Choix obligatoires et conditions** (spec 101, ANO-09) : `required` (choix exigé dès que
  l'option est proposée, commun à un groupe : un groupe = une question) et `dependsOn` (proposée
  seulement si l'une des options listées, même portée, hors de son groupe, est choisie par le même
  porteur ; en chaîne, jamais en boucle). Règles **pures et partagées** client/serveur dans
  `@/modules/ticketing/schemas` (`applicableOptionIds`, `pruneSelected`, `missingRequired`,
  `dependencyError`) : le formulaire masque, retire d'office et n'affiche plus « Aucun » ;
  `planSelections` refuse en 400 une option non proposée ou un choix manquant (participant
  nommé), à l'inscription comme à la modification d'une réservation. Contrôle de cohérence à
  l'enregistrement (écran, MCP, import), conservé à l'export/import/duplication (clés `oN`).
  Sans réglage : facultative et toujours proposée (rétrocompatible)
- **Événement sans billets** (spec 106) : `TicketingEvent.ticketsEnabled` (défaut vrai), case « Billets
  nominatifs » des Règles. Faux : aucun lien de billet dans les emails (`bookingMail.withTickets`),
  « Ma réservation » sans QR, `getTicket` en 404, pas d'onglet « Visuel du billet » ; écrans de
  terrain inchangés. MCP `update_ticketing_event`, export/import/duplication (absent = vrai)
- **Options par tranche d'âge** (spec 104) : `ageGroups` d'une option par participant (vide :
  toutes). `openToAge` (`@/modules/ticketing/schemas`) filtre le formulaire et la page de
  réservation ; `planSelections(…, ageGroup)` refuse en 400 une option fermée à la tranche et
  n'exige jamais une obligation d'une autre tranche. Écran Options, MCP `edit_ticketing_option`,
  export/import
- Koinonia n'encaisse rien : Wero, Revolut, virement sur un IBAN **propre à l'événement** (jamais
  celui de l'église), espèces, chèque. État de paiement **par élément** (entrée, option) ;
  « J'ai payé » → déclaré → confirmé ou refusé par le trésorier ; encaissement direct borné par
  rôle ; annulation libre, remboursement selon les règles de chaque élément
- Emails au contact : `sendEmail` direct s'il n'a pas de compte (liste blanche), sinon
  `createNotification` (domaine `ticketing`). Tâche cron `ticketing` (15 min) : relance avant la
  date limite des options, libération des options non réglées (sauf paiement sur place), rappel
  de la veille, clôture 24 h après la fin, purge des données nominatives après la durée de
  conservation
- Écrans de terrain **hors ligne** ([ADR-0026](docs/adr/0026-ecrans-hors-ligne.md)) :
  `/evenements/billetterie/[id]/controle` (accueil) et `/evenements/billetterie/[id]/restauration` — instantané
  d'empreintes, file IndexedDB, synchronisation idempotente (`…/sync`), présences **calculées** à
  partir des passages, seuils de jauge 90 % et 100 % notifiés une fois. L'équipe (postes,
  affectations, badges) est propre à l'événement ; « Mon planning » la lit seulement
- **Site et assistants IA** (spec 084, ADR-0031) : les outils MCP du site (`_actions/site.ts`) ne sont
  proposés que si le drapeau d'instance des sites est actif (prédicat `ticketingSites`,
  `src/lib/ticketing-sites-flag.ts` : `TICKETING_SITES_ENABLED`, coupé par défaut ; posé au build
  par `deploy-staging.yml`, absent du build de production) ; coupé, ni onglet Site, ni carte
  d'activation, ni site servi. L'activation par l'église ne décide que de la diffusion publique ; le jeton garde l'**opération**,
  réappliquée sur le brouillon courant, avec une empreinte limitée à la portion touchée (lot atomique
  `edit_ticketing_site_batch`). Images : variantes WebP 640/1280/2400, SVG rastérisé (jamais stocké),
  `alt` obligatoire, téléversement par URL via `src/lib/safe-fetch.ts` (garde SSRF : IP vérifiée et
  épinglée, https, aucune redirection) ; images en attente (`key = "pending"`) purgées par la tâche
  billetterie. `duplicate/export/import_ticketing_event` : brouillon, jamais d'IBAN ni de donnée personnelle
- **Purge des réservations de test** (spec 099) : `configure` (Organisateur, `ticketing:manage`
  implicite), onglet Paramètres et outils MCP `purge_ticketing_test_bookings_*`. Aperçu chiffré
  (`previewTestPurge`, empreinte) puis `purgeTestBookings` en une transaction, nom court recopié :
  **toutes** les réservations et ce qui en dépend (participants, options, paiements, passages,
  ventes sur place), `nextReference` remis à 1, alertes de jauge à zéro ; paramétrage, équipe,
  site et billet conservés ; impossible une fois clôturé. `testPurgedAt` : la synchronisation
  refuse toute opération de terrain datée d'avant. Journalisée en nombres seulement
- Planning de l'équipe (onglet Équipe) : vue par poste, affectation modifiable (poste, créneau ;
  la personne est prévenue), comptes filtrés par département (responsabilité ou fiche STAR liée,
  lus en base sans importer `planning`) — aide à la recherche, jamais une restriction
- **Site d'événement** (spec 084, [ADR-0031](docs/adr/0031-sites-evenement-routage-par-hote.md)) :
  onglet « Site » (thème, pages, blocs en document JSON validé par `siteDocumentSchema`, texte riche en
  Markdown restreint, contrôle de contraste), publié sur `<slug>.SITE_BASE_DOMAIN` si l'Admin de l'église
  a activé les sites (`church:settings`, coupé par défaut). **Rôle d'événement Communication** : seul geste
  `site` (avec l'Organisateur) ; ni chiffres, ni paiements, ni domaine. Un hôte de site ne sert qu'une
  liste blanche (jamais l'application ni Auth.js, aucun cookie). **Domaine dédié** : demande par
  l'Organisateur (`configure`), vérification DNS, approbation du Super Admin (`/plateforme/site-domains`),
  recontrôle quotidien (cron `ticketing-site-domains`) ; le proxy lit un cache mémoire (60 s) fourni
  par `/api/internal/site-hosts`, et Traefik interroge `/api/internal/traefik` — ces deux adresses
  exigent la boucle locale **et** `TRAEFIK_PROVIDER_TOKEN`. Pages automatiques (Billetterie, Menus,
  Infos pratiques) construites sur `getPublicEvent` seulement : aucune donnée personnelle. En-tête : bouton
  d'inscription hors menu (`HeaderBooking`, même adresse `/inscription/…`, couleur d'accent, libellé
  `theme.bookingLabel`, refusé par le portail ; fermé ⇒ « Ma réservation », terminé ⇒ absent). Pilotable
  par l'assistant IA (`_actions/site.ts`)
- **Images du site depuis l'assistant** (spec 087) : page `/evenements/billetterie/[id]/images` (rôle `site`, dépôt
  multiple, route d'upload de l'éditeur réutilisée) ; outil `ticketing_site_upload_link` (adresse de
  cette page) ; `upload_ticketing_site_asset` accepte aussi `file` (`download_url`/`file_id`, client IA
  compatible, `_meta` `openai/fileParams`) — exactement un de `file`/`source`, même garde `safeFetchImage`

- **Visuel du billet** (spec 088) : onglet `?vue=billet`, `configure` écrit et `read` consulte.
  `ticketVisualDraft` et `ticketVisualPublished` sont indépendants ; images WebP réencodées en
  `TicketingTicketImage`, appartenant à l’événement. PNG/PDF par le jeton existant du billet,
  actif uniquement, sans cache ; QR inchangé sur fond blanc avec marge. `address` complète le
  lieu dans les paramètres. MCP : `ticketing_ticket_visual`, `upload_ticketing_ticket_image`,
  `edit_ticketing_ticket_visual`, `unpublish_ticketing_ticket_visual` (aperçu/confirmation), sans
  dépendance au drapeau des sites. Email inchangé.

**Spécificités du module campagnes de collecte** (spec 090, [ADR-0032](docs/adr/0032-campagnes-de-collecte.md))
— désactivable (`ENABLED_MODULES`) :
- `campaigns:manage` (Super Admin, Admin) crée une campagne **par import** et l'administre.
  **Gestionnaires** = données (`campaign_managers`), pas une permission : seul l'Admin ou un
  gestionnaire en ajoute ou en retire, jamais le dernier. Un gestionnaire lit tout, y compris les
  questionnaires `confidential`. L'église qui fait foi est celle de la campagne (autre église ou
  aucun droit : 404). `campaigns` n'importe aucun autre module
- **Répondants** (`campaign_respondents`) : comptes de l'église ou, par exception, personne sans
  compte munie d'un lien personnel `/collecte/<jeton>` (HMAC de `CAMPAIGNS_TOKEN_SECRET`, à
  défaut `AUTH_SECRET` ; seule l'empreinte est stockée ; régénérer le lien révoque l'ancien)
- **Définition** JSON `koinonia.campaign` v1 (`schemas.ts`), importée par **aperçu puis
  confirmation** (idempotente par `(église, clé)`). L'import est **bloqué** s'il ferait perdre des
  réponses ou des fichiers (question supprimée, type changé, choix utilisé retiré, destinataire ou
  questionnaire supprimé)
- **Réponses** par code d'item, avec qualificatif (`EXACT`, `ESTIMATE`, `TO_RESEARCH`,
  `NOT_APPLICABLE`, `NSP`) et note ; sauvegarde partielle ; soumission permise avec des « à
  rechercher ». Règles de cohérence **déclaratives** (`rules.ts`) : alertes, jamais bloquantes
- **Cycle** : `NOT_STARTED` → `IN_PROGRESS` → `SUBMITTED` → `CHANGES_REQUESTED` (motif) ou
  `VALIDATED` par le gestionnaire, avec la case « validé par la Pasteure » (`pastoralValidated`)
- **Fichiers** : type vérifié **sur le contenu** (`sniff.ts` : PDF, XLSX sans macro, CSV ; 10 Mo),
  servis en pièce jointe, droits revérifiés à chaque téléchargement. Purgés `fileRetentionDays`
  (30) après la clôture par la tâche cron `campaigns` (`runCampaignTasks`), qui envoie aussi la
  relance J-2
- Notifications du domaine `campaigns` (ouverture, relance, correction demandée, soumission) :
  **jamais de valeur de réponse** dans le texte. Exports XLSX/CSV (`exports.ts`)
- **Évolutions post-recette** (spec 091) : **Communication** (`messages.ts`) : messages à copier
  (format WhatsApp), composés à partir de l'état réel (compteurs et taux **par contribution**) ;
  **rien n'est envoyé** ni compté comme relance. Huit types, dont quatre collectifs (annonce de
  lancement, point d'avancement, relance collective, clôture et remerciements). Collectif : jamais de lien personnel, de valeur
  ni d'email, confidentiels exclus par défaut ; individuel : un message par personne, avec son
  lien direct (adresse Koinonia, ou lien personnel actif pour une personne sans compte). Textes
  par défaut, modèles par campagne (`Campaign.messageTemplates`, `campaign.messages` du format v1).
  **Cycle** : *Rouvrir* une contribution soumise (motif facultatif, réponses et fichiers gardés,
  répondant prévenu) ; *Annuler la validation* (retour à « Soumis », mention de la Pasteure
  retirée) avant de rouvrir une validée. **Répondants** : *Remplacer* en un geste (la
  contribution suit, l'ancien perd tout accès, lien compris) ; retirer le dernier répondant
  valide d'un destinataire d'une campagne ouverte est refusé ; échéance modifiable par
  contribution. **Suivi** : préparation de l'ouverture (`/readiness`), filtres (à rechercher,
  estimations, manquants, contrôles, fichiers), questions concernées, « Exploitable » distinct de
  « Soumis ». **Aperçu répondant** (`/demandes/questionnaires/[id]/apercu/[formId]`, rien n'est enregistré).
  **Définition** : export `koinonia.campaign` v1 sans réponse, fichier, répondant ni lien
  (réimport « inchangé ») ; *Dupliquer* = structure seule, en brouillon. **Éditeur graphique**
  (`/demandes/questionnaires/nouveau`, `/demandes/questionnaires/[id]/editer`) : produit le même document et l'enregistre
  **par l'import** (mêmes aperçu, blocages et révisions) ; règles complexes en JSON. MCP :
  `campaign_import_contract`, `campaign_structure`, `export_campaign_definition`,
  `reopen_contribution_*` (aperçu puis confirmation) ; les questionnaires confidentiels sont
  **omis** de l'export et de la structure, et **conservés d'office** à l'import de l'assistant.
- Entrée « Questionnaires » (`/demandes/questionnaires`) dans l'espace **Demandes**, vue pastorale comprise
  (`hasCampaignsSpace`) ; carte « Questionnaires à remplir » sur l'Accueil. MCP : lectures `campaigns_list`/`campaigns_progress` (prédicat
  `campaignManager`, `_viewer.ts`) et actions `import_campaign`/`set_campaign_status` (aperçu →
  confirmation) — **jamais de valeur, de fichier ni d'email** ; un questionnaire confidentiel ne
  montre que son état, et les contrôles qui lisent ses codes sont masqués

**Spécificités du module formulaires** (spec 079, [ADR-0030](docs/adr/0030-moteur-de-formulaires.md)) —
désactivable (`ENABLED_MODULES`) :
- `forms:manage` (Super Admin, Admin, Secrétaire) ouvre `/evenements/formulaires` (espace Agenda, bloc
  « Inscriptions » avec la Billetterie) : construire (13 types de questions, choix avec places, condition
  d'affichage sur une question précédente), publier, clôturer, dupliquer, supprimer, voir et
  exporter les réponses. L'église qui fait foi est celle **du formulaire** (`requireFormManage`,
  `@/modules/forms/auth`). Dès qu'il y a des réponses, `assertSafeEdit` borne la modification
- **Moteur** (`parseAnswers`, schéma dérivé des questions ; `visibleQuestionIds` dans
  `@/modules/forms/schemas`, partagé avec la page) : seule porte d'entrée des réponses, une question
  masquée est ignorée. `forms` n'importe aucun autre module (règle dependency-cruiser)
- Répondre : `/f/<église>/<formulaire>` public (Turnstile, débit limité, question Email
  obligatoire **ajoutée d'office** par `ensureContactQuestion` pour l'accusé, les doublons et
  « Retrouver ma réponse » (`…/recover`, lien renvoyé à l'adresse, même réponse qu'elle soit
  connue ou non), lien « Gérer ma réponse » `/f/reponse/<jeton>`, jeton dérivé dont seule
  l'empreinte est stockée) ou réservé aux comptes de l'église ; les
  places se comptent sous verrou de la ligne `forms` ; un doublon public reçoit le lien par
  email, jamais à l'écran. Formulaire indisponible pour toute raison : même message
- **Sondage anonyme** : ni compte, ni email, ni heure (jour seul), identifiants UUID v4, pas de
  `logAudit` à l'envoi ; « déjà répondu » par `form_anonymous_receipts`, sans lien vers la réponse
- Notifications domaine `forms` : accusé (email direct sans compte, liste blanche ;
  `createNotification` avec compte) ; signal au secrétariat **regroupé** par la tâche cron `forms`
  (15 min, sans nom). Fin des réponses ⇒ clôture ; purge `forms-purge` à
  `closedAt + retentionMonths` (12 par défaut, 24 au plus), totaux gardés dans `forms.totals`
- **Inscriptions à sessions** (lot 2) : sessions d'un ou deux jours, niveaux avec places ; question
  « Session et niveau » ajoutée d'office (`ensureRegistrationQuestion`). Liste d'attente : une
  seule règle, `fillOpenPlaces` (`services/waitlist.ts`), sous le verrou après toute place
  libérée ; place proposée tenue `offerHoldHours`, puis expirée par la tâche `forms`.
  **Intervenants** : donnée par formulaire (`getFormAccess`/`scopeWhere`, `@/modules/forms/auth`),
  réponses et présence de leur périmètre, sans adresse, sans export ; éteints à la clôture (le
  lendemain de la dernière session)
- **Résultats et participation** (lot 3) : `formResults`/`aggregate` (`services/results.ts`), sur
  les réponses confirmées, sans identité (textes triés, emails et téléphones seulement comptés).
  Participation : questions « Je viens » / « Nombre d'accompagnants » (`config.participation`),
  total des participants ; rattachement à un événement d'église ou de billetterie validé par
  `src/app/api/forms/_events.ts` (ADR-0027), bloc `EventFormsBlock` via `listFormsForEvent`
- **Accès délégué** (spec 085) : un compte reçoit l'accès « Formulaires » de la part de `forms:manage`
  (`forms_grants`, bouton « Accès » de `/evenements/formulaires`) et ne gère que **ses** formulaires
  (`Form.createdById`) ou ceux **partagés** avec lui (`form_managers`, co-gestionnaire : tout sauf
  supprimer et gérer le partage). Ce sont des données, pas une permission : `getFormAccess`
  (`via: "role" | "author" | "comanager"`), `requireFormManage(id, { owner })`, `getFormsCapability`
  (`"all" | "own" | null`) dans `@/modules/forms/auth` ; formulaire d'autrui ⇒ 404. Retirer l'accès
  suspend aussi les partages de la personne (lignes conservées). Rattachement à un événement
  borné par `events:view` / rôle d'événement de billetterie (`_events.ts`)

**Spécificités du module portail** (spec 094, [ADR-0034](docs/adr/0034-moteur-de-pages-partage.md)) —
désactivable (`ENABLED_MODULES`), dépend de `core` seul :
- Le **portail d'accueil** public `/bienvenue/<slug>` (sans session ni cookie) se prépare sous
  `/personnes/portail-accueil`. Droits résolus par `getPortalAccess` (`@/modules/portal/auth`) :
  `portal:publish` (Super Admin, Admin, Secrétaire) ou responsable / adjoint d'un département
  `INTEGRATION` → préparer **et** publier ; membre de ce département (fiche STAR liée) → préparer
  seulement ; son Ministre n'y gagne rien. Sans droit, ou autre église : 404
- Un brouillon et un instantané publié (`church_portals`) : le public ne lit que l'instantané.
  L'adresse est copiée du nom court de l'église à la création et **ne change plus** (QR imprimé).
  Jamais publié, retiré ou adresse inconnue : même « page non disponible ». Une image
  (`church_portal_assets`) n'est servie au public que si la version publiée la montre
- **Un schéma de document par usage** sur le moteur partagé (`src/lib/site-engine/`) : le portail
  ajoute le bloc `channel` (adresse `https://whatsapp.com/channel/…`, jamais un lien de groupe ;
  sans adresse, non rendu) et la destination `journey` (`family | families | appointment |
  serving | { form }`) ; il refuse inscription billetterie, compte à rebours et pages
  automatiques. La billetterie et son assistant IA refusent `channel` et `journey`
- Les démarches sont résolues dans `src/app/bienvenue/_journeys.ts` (le module n'importe aucun
  autre module) et leurs boutons **masqués** quand elles sont indisponibles. Annuaire des familles :
  `NEXT_PUBLIC_FAMILIES_URL` / `FAMILLES_URL`, sans défaut pour le portail

**Spécificités du guide du conseiller** (spec 094, module `integration`, **aucune permission propre**) :
- Contenu **privé** de formation de l'équipe d'accueil, `/personnes/integration/guide[/<chapitre>]`,
  rédigé sur `…/guide/edit`. Droits résolus par `getGuideAccess` (`@/modules/integration/auth`) :
  lecture pour les départements `INTEGRATION` / `MSDP` (responsabilité ou fiche STAR liée) et les
  bergers affectés, quel que soit le rôle (le Ministre du ministère n'y gagne rien) ; lecture, rédaction et publication pour
  `integration:manage` et le responsable / adjoint d'un département `INTEGRATION`. Sans droit ou
  autre église : 404 ; lecteur sur la rédaction : 403
- `integration_guides` (brouillon + instantané publié) et `integration_guide_assets` (images WebP,
  PDF vérifiés sur le contenu, 10 Mo, `src/lib/pdf.ts`). Le lecteur ne reçoit que la version
  publiée sans ce qui est masqué (`readerDocument`) ; un fichier ne lui est servi que si elle le
  montre, droits revérifiés à chaque téléchargement, `Cache-Control: private, no-store`, PDF en
  pièce jointe
- Jamais public : aucune route dans `routes.public`, pages non indexées, **exclues du cache du
  service worker** (`public/sw.js`), aucun suivi individuel de lecture
- Schéma propre sur le moteur partagé (`guideDocumentSchema`) : blocs `checklist`, `verse`,
  `snippet`, `document`, destination `screen` (liste fermée, sans donner aucun droit), un niveau de
  sous-chapitres, 40 pages. La billetterie et le portail refusent ces éléments ; le guide refuse
  les leurs, et aucun usage ne peut référencer les fichiers d'un autre
- Contenu initial générique en sept chapitres (`defaultGuideDocument`), sans coordonnée personnelle
- **Portail et guide par l'assistant IA** (`_actions/portal.ts` / `guide.ts`, socle `content.ts`) :
  lectures `integration_portal` / `integration_guide`, `describe_portal_blocks` /
  `describe_guide_blocks`, `portal_assets` / `guide_assets`, `portal_upload_link` /
  `guide_upload_link` ; actions en aperçu puis confirmation `edit_portal_theme`, `edit_portal_page`,
  `edit_portal_block`, `edit_portal_batch`, `upload_portal_asset`, `delete_portal_asset`,
  `publish_portal`, et `edit_guide_page`, `edit_guide_block`, `edit_guide_batch`,
  `upload_guide_asset`, `delete_guide_asset`, `publish_guide`. Prédicats `portalEditor`,
  `portalPublisher` (publier, retirer), `guideEditor` (un lecteur n'a aucun outil) ; droits
  revérifiés à chaque appel. Aucun outil ne touche un dossier, une demande, une personne ou la
  mention de confidentialité, et aucune question n'entre dans `MCP_TOOLS`. Opérations de document
  partagées avec le site d'événement (`_actions/document-ops.ts`, avec `duplicate` et `hidden` pour
  ces deux usages) ; empreinte limitée à la portion touchée, lue opération par opération sur le document
  intermédiaire ; champ sans effet refusé ; résumé montrant le texte écrit, les liens et le contenu
  supprimé ; publication listant les pages et le thème changés ; fichiers en attente plafonnés à 10 et
  purgés après une heure (tâche cron `content-assets-purge`), PDF par adresse sous la même garde
  SSRF que les images (`safeFetchPdf`)

**Spécificités du module messages** (spec 071) :
- `messages:publish` (Super Admin, Admin, Secrétaire) ouvre `/admin/messages` : publier, programmer,
  corriger et retirer un **message système** dans son église. Un message pour **toute l'instance**
  (`churchId` nul) exige en plus le Super Admin (`requireMessageAuthorAccess`,
  `@/modules/messages/auth`) ; pour un message existant, l'église qui fait foi est celle du message
- Public décrit par critères (rôles, ministères, départements, « responsables seulement »), stocké
  en JSON validé par Zod, **évalué à l'affichage** (bandeau, détail, reçus) et **résolu une fois**
  au début de la période pour la notification (`resolveRecipients`, `isInAudience` : même règle).
  Ministère ou département = ses responsables (`user_departments`, Ministre du ministère) et, sauf
  « responsables seulement », ses membres (fiche STAR liée au compte)
- Bandeau sous la barre supérieure (`SystemMessageBanner`, prop `banner` d'`AuthLayoutShell`) ;
  « fermé » est un reçu en base (`system_message_receipts`) donc vaut sur tous les appareils ;
  un message Urgent ne se ferme pas. Statistiques globales (visées, vues, fermées), jamais de
  liste nominative
- Notification au début de la période (envoi immédiat à la publication, tâche cron
  `system-messages` pour les messages programmés et en rattrapage ; `notifiedAt` pris de façon
  atomique) dans le domaine « Messages de l'administration » (`system-messages`). **Exception
  Urgent** : `notifyUsers(…, { emailPolicy: "always" })` envoie l'email malgré la préférence
  ([ADR-0025](docs/adr/0025-email-urgent-hors-preference.md)) — seul usage autorisé de cette
  option ; la notification native suit toujours la préférence

**Spécificités du module candidatures** (spec 077) :
- `serving:manage` (Super Admin, Admin) ne fait que l'administration : l'accès réel passe par
  l'équipe **Vie des STAR** (fonction de département `VIE_DES_STAR`), résolue objet par objet
  dans `@/modules/serving/auth` — Secrétaire exclu. Avant affectation, seuls le PVS et l'Admin
  voient la fiche ; après, les responsables et Ministres des départements affectés (plus après
  un renvoi) ; une fois accueilli, le STAR voit sa propre fiche dans « Mon profil »
- Formulaire public `/servir/<slug>` (404 sans département PVS), photo réencodée, notifications
  lien seul, copie à `Department.contactEmail` du PVS (liste blanche `sendEmail`)
- Le module ne peut importer ni `planning` ni `core` : les routes injectent
  `attachMemberToDepartment`/`detachMemberFromDepartment` et le logo de l'église
- **Entretiens** (spec 082) : le PVS propose des créneaux (`/personnes/candidatures/entretiens`, un par
  un ou en série, à l'heure de Paris via `src/lib/paris-time.ts`, personne qui reçoit = membre du
  PVS, lieu ou visio, jamais de chevauchement) ; le candidat choisit après l'envoi de sa fiche et
  gère son rendez-vous par `/entretien/<lien>` (public, jeton dérivé de `SERVING_TOKEN_SECRET`,
  empreinte seule stockée ; « Retrouver mon rendez-vous » renvoie le lien, même réponse qu'il soit
  connu ou non), jusqu'à 24 h avant. Un créneau = un candidat (prise conditionnelle sur
  `bookedAt`). Sans rendez-vous : repère « À planifier » avec raison, relance du PVS tous les
  `schedulingReminderDays` (14), invitation par email à chaque vague de créneaux (≤ 1/24 h).
  « À compléter » et « deux absences d'affilée » sont calculés ; l'issue (réalisé, absent,
  excusé) est toujours notée par une personne. Non-retenue ⇒ rendez-vous annulé, message neutre ;
  effacement ⇒ créneau libéré sans message. Rappels de la veille, « issue à noter » et relances
  par la tâche cron `serving`
- **Formulaire paramétrable** (spec 103, [ADR-0038](docs/adr/0038-formulaires-versionnes-par-instantane.md)) :
  chaque église construit son formulaire « Servir » sur `/personnes/candidatures/formulaire`
  (définition JSON par sections, `@/modules/serving/schemas`) — écriture par Super Admin,
  `serving:manage` et responsables / adjoints PVS (`canEditServingForm`, `requireServingFormEdit`),
  lecture par toute l'équipe PVS. Brouillon (`serving_forms`, révision optimiste) puis mise en ligne
  d'une **version immuable** (`serving_form_versions`) ; une candidature garde sa version
  (`formVersionId`, nul = `DEFAULT_SERVING_FORM`, figé par test d'empreinte) et ses réponses
  (`answers`). Fiche, « Mon profil » et PDF passent par `buildApplicationSheet` (libellé de fiche,
  « Afficher dans le PDF »). Prénom, nom, date de naissance, téléphone, email, photo : questions
  à rôle non supprimables, recopiées dans les colonnes ; au moins un téléphone ou un email.
  Moteur pur partagé avec `forms` dans `src/lib/form-engine/` (aucune dépendance entre modules) ;
  version remplacée acceptée 24 h, sinon 409 `FORM_CHANGED`

**Spécificités du Comptable** (`ACCOUNTANT`) :
- Seul rôle (hors Super Admin/Admin) avec `accounting:manage` : traite les demandes financières
  (validation, rejet, saisie des paiements)
- A aussi `accounting:view` (consultation globale, comme Ministre/Resp. département sur leur
  périmètre) et `accounting:stats`
- **Justificatifs après la remise** (spec 078) : à la dernière tranche confirmée d'une avance ou
  d'une note de frais sans pièce, `openJustificationIfDue` (dans la transaction du versement)
  ouvre une `FinancialJustification` (une par mois pour une série). Le demandeur seul dépose
  factures et dépensé ; la compta (`accounting:manage`) accepte, renvoie, dispense, confirme la
  restitution (« Rendu sur » validé par `src/app/api/accounting/_treasury.ts`, lu par la
  trésorerie via `listTreasuryReturns`, ADR-0027). Relances par la tâche cron
  `accounting-justifications` (prise atomique sur `nextReminderAt`), escalade dès la 3e aux
  responsables et au Ministre. Jamais de relance pour la Navette, une note issue de la navette ou
  une note liée (`overageOfJustificationId`) ; l'arriéré (payé avant la mise en service) se réclame par la compta (`claimJustification`, action `claimJustification` de `PATCH /api/accounting/requests/[id]`). Les statistiques rangent chaque euro versé dans une
  seule case (`fund-tracking.ts`, versé = somme des cases) sans toucher aux indicateurs existants
- **Demander une pièce** (spec 086) : `requestPiece`/`cancelPieceRequest` (`PATCH
  /api/accounting/requests/[id]`, `accounting:manage`) posent un état sur la demande
  (`pieceRequested*`) ; le demandeur **seul** dépose alors un lot de fichiers par
  `POST …/requests/[id]/pieces` (`submitPieces`, droit tiré de l'objet : pas de `accounting:submit`
  exigé, STAR compris), hors de la règle « Soumise » de `POST /api/accounting/attachments`, laissée
  intacte. Le premier lot referme l'état (prise conditionnelle) et prévient la compta une fois
- **Archives et retours du comptable** (spec 089) : une demande close (validée, tout remis, rien à
  justifier ni à déposer) sort d'office de la file ; `archive`/`unarchive` (`PATCH
  /api/accounting/requests/[id]`) l'archivent à la main, mais toute action en attente de la compta
  la ramène (`isRequestArchived`). « Voir » une pièce : `?inline=1`, PDF et images seulement.
  « Payé depuis » se corrige après la remise (`PUT /api/accounting/payments/[id]/treasury-account`,
  mois ouvert pour l'ancien et le nouveau compte, validé par `_treasury.ts`)
- Pas d'accès au planning, aux membres, aux événements, au discipolat ni à la section admin
- Conserve `audio:listen` et les permissions transverses du module emploi (`jobs:*`, hors
  `jobs:manage`)

**Spécificités du Ministre dans la gestion des accès** (spec 031, issue #467) :
- `access:manage` remplace l'ancien emprunt de `events:manage` sur
  `POST/PATCH/DELETE /api/users/[userId]/roles` — aligné sur la garde de la page `/admin/access`
- Un Ministre au périmètre restreint (`getUserMinistryScope`) ne peut attribuer/modifier/retirer
  que des rôles rattachables (`MINISTER`, `DEPARTMENT_HEAD`, `STAR`), et seulement dans **ses**
  ministères — jamais un rôle transverse à l'église (`ADMIN`, `SECRETARY`, `REPORTER`,
  `ACCOUNTANT`, `DISCIPLE_MAKER`, `PASTORAL_CARE_REFERENT`)
- L'anti-escalade `canGrantRole` (`src/lib/roles.ts`) s'applique en plus de ce périmètre :
  attribuer ou retirer Admin/Secrétaire exige `access:admins` dans l'église (Admin, Super Admin),
  et le rôle Super Admin ne s'attribue que par un Super Admin

**Spécificités de l'Admin d'église** :
- Administre **son** église : `church:settings` ouvre les profils pastoraux, les paramètres de
  l'église (`/admin/eglise/[churchId]`, lien « Paramètres de l'église » : emails du
  secrétariat et de la comptabilité, couleur, responsable pastoral) et l'historique des
  modifications de l'église ; `access:admins` lui permet de nommer ou retirer un Admin ou un
  Secrétaire dans cette église
- Dépose le **logo de son église** (spec 072) dans ces mêmes paramètres : une image pour fond
  clair et une, facultative, pour fond sombre (table `church_logos`, service
  `@/modules/core`, `/api/churches/[churchId]/logo`, lecture réservée aux membres de l'église).
  Il remplace les plumes ICC dans la sidebar et la barre du haut (`ChurchMark`, variante `dark:`
  pour le thème) ; la page de connexion garde les plumes
- Reste réservé au Super Admin (`church:manage`, plateforme) : créer, onboarder ou supprimer
  une église, en changer le nom, l'adresse publique (slug) ou le superviseur, les sauvegardes,
  les ministères et départements « système », et le rôle Super Admin
- Ne change pas non plus l'**icône de l'application** (spec 069) : réglage de plateforme (une
  icône pour toute l'instance, l'application installée étant liée à une seule adresse), écran
  `/plateforme/app-icon` et API `/api/admin/app-icon` derrière `requireSuperAdmin()`. Variantes
  préparées en base (`app_icon_variants`, service `@/modules/core`), servies par
  `/api/app-icon/<variante>.png` (redirection vers `public/brand/` sans icône déposée) et par le
  manifeste dynamique `/api/app-icon/manifest` — `public/manifest.json` n'existe plus

**Spécificités du Reporter** :
- Accès en lecture aux événements (`events:view`)
- Accès en lecture/écriture aux comptes rendus (`reports:view` + `reports:edit`)
- Pas d'accès au planning, membres, ou administration

**Spécificités du module audio** — le tableau ci-dessus ne suffit pas :
- `/medias/audio` est un espace à onglets à droits distincts (spec 021), un seul lien de navigation
  **« Audio »** conditionné par `audio:listen` — chaque onglet vérifie en plus son propre droit
  server-side (l'onglet masqué ne dispense jamais du contrôle) :
  - `/medias/audio/ecouter` (+ `/medias/audio/ecouter/[id]`) — **(re)Écouter**, bibliothèque des cultes publiés,
    `audio:listen` — accordée à **tous les rôles**, y compris STAR
  - `/medias/audio/production` (+ `/medias/audio/production/[id]`) — **Production**, file d'attente et
    dépot/nommage, `requireAudioAccess("audio:view", …)`
  - `/medias/audio/parametres` — **Paramètres**, couverture par défaut et modèle de séquences,
    `requireAudioAccess("audio:manage", …)`
- `requireAudioAccess(permission, churchId)` vérifie d'abord les permissions de rôle, puis
  retombe sur `isCaptureTeamMember()` — un STAR de l'un des départements de captation audio passe
  donc le contrôle **quelle que soit la permission demandée**, sans rôle dédié
- `requireAudioUnpublishAccess(churchId)` est volontairement plus strict : `audio:manage` ou
  `isCaptureTeamLead` (responsable/ministre d'un département de captation audio) uniquement — pas
  de passe-droit pour un simple STAR, dépublier engageant plus que publier
- Le département de captation se configure comme une **fonction de département**
  (`Department.function = "CAPTATION_AUDIO"`) dans `/admin/departments/functions`
  (`events:manage`) — plus de colonne dédiée sur `AudioSettings`, et plus de page
  `/admin/audio/settings` (jamais mise en production, supprimée sans redirection). Depuis la
  spec 046, **plusieurs départements** peuvent porter la même fonction : les demandes sont
  routées par fonction (déduite du type de demande via `functionForRequestType`), pas par un
  département résolu à la création — la file est partagée par tous les départements de la
  fonction, et une demande suit la fonction même si un département en est retiré ensuite

**Spécificités de l'espace « Communication & Production »** (spec 049, remplace la spec 043 —
même pattern d'accueil à cartes que l'espace Audio ci-dessus) :
- `/medias` est un accueil à cartes filtrées (`SpaceHome`, `buildMediaSpaceCards` dans
  `src/lib/media-space.ts`) — redirection directe si une seule carte accessible. Cartes
  possibles : **Photos** (`/medias/photos`, ex-Événements médias), **Visuels** (`/medias/visuels`
  + `/medias/visuels/demandes`, onglets internes via `buildVisualsTabs`), **Réseaux sociaux**
  (`/medias/reseaux-sociaux`) — calculées par `resolveMediaSpaceAccess` (layouts `/medias` et
  `/communication`) ou reconstruites sans requête supplémentaire dans `(auth)/layout.tsx`
- Deux activités distinctes avec fonctions de département propres : `PHOTOS` (photos
  d'événements) et `PRODUCTION_MEDIA` (visuels + demandes de visuels). `isMediaTeamMember(session,
  churchId, domain)` (`src/lib/auth.ts`) résout l'équipe par activité, avec repli : si aucun
  département de l'église ne porte la fonction `PHOTOS`, Production Média garde la gestion des
  photos (aucune église ne perd cet accès au déploiement)
- Le partage n'est plus un écran dédié (« Collections » a disparu) : c'est une action
  (« Partager une sélection ») depuis Photos ou Visuels, et un bouton « Partages (N liens
  actifs) » sur l'accueil ouvre le tiroir de gestion (`src/modules/media/services/shares.ts` :
  `listActiveShares`/`countActiveShares`/`revokeShare`, filtrés au périmètre de l'appelant via
  `getMediaShareScope`) — une collection mixte photos+visuels reste masquée à une équipe qui n'a
  que l'un des deux périmètres
- **Galerie** (spec 080, `/medias/galerie`, 4e carte) : vue de lecture sur les médias validés de
  l'église (photos `APPROVED`, visuels `VISUAL` `APPROVED`/`FINAL_APPROVED` en dernière version),
  service `listLibraryItems` (`@/modules/media`, pagination par curseur `date|type|id`). Accès :
  `requireMediaGalleryAccess` (`src/lib/auth.ts`) — `media:view`, équipes Photos / Production
  Média / Communication, `isMediaMinister` (Ministre d'un ministère qui porte l'une de ces
  équipes) ou **accès nominatif** valide (`media_gallery_grants`, `grantOnly` : lecture et
  téléchargement, jamais de partage). Les accès nominatifs se gèrent par
  `requireMediaGalleryGrantAccess` (Admin de l'église, Ministre média, Super Admin), journalisés
  et notifiés. Le partage d'une sélection réutilise les collections (`photoIds`/`fileIds` dans
  leur config) ; le préfixe `/api/media/gallery` étant public (liens par jeton), l'API de la
  galerie vit sous `/api/media/library`
- **Photos importées par ticket** (spec 095) : validées d'office (`APPROVED`, `validatedBy` = l'auteur du
  ticket) ; contrôle du contenu réel (JPEG/PNG/WebP) et empreinte `contentHash` partagés avec l'écran
  (`storeEventPhoto`, `src/modules/media/services/photo-upload.ts`). Section « Imports par l'assistant »
  sur la page de l'événement ; le script d'import est servi depuis `public/outils/`
- **Photos exportées par ticket** (spec 096) : seules les photos `APPROVED` au moment du téléchargement,
  sous leur nom d'origine (`.jpg`), jamais d'écrasement (nom suffixé). Section « Exports par
  l'assistant » à côté des imports ; script d'export servi depuis `public/outils/`
- Le lien « Audio » reste séparé : équipe et permissions différentes (`audio:listen` ouvert à
  tous les rôles, contrairement aux permissions média réservées aux équipes Photos/Production
  Média/Communication)

## Multi-tenant

Chaque église (`Church`) est un tenant isolé. Les données sont rattachées à une église via `churchId`. Un utilisateur peut avoir des rôles différents dans plusieurs églises via `UserChurchRole`.

## Gestion des versions

- Version source de vérité : `package.json` > `version`, **jamais modifiée à la main** : le
  workflow Release (semantic-release, `.releaserc.json`, `tools/release/`) la calcule à partir des
  commits depuis le dernier tag et la committe (`chore: release vX.Y.Z`)
- Releases via tags git `v*` (le CI vérifie la correspondance tag/version)
- La version s'affiche dans le footer du layout authentifié
- Changelog dans `CHANGELOG.md`

## CI/CD

- **GitHub Actions** (`.github/workflows/ci.yml`) : commitlint (commits et titre de la PR) + typecheck + lint + lint:boundaries + tests sur chaque PR, rejeu des migrations Prisma sur MariaDB vierge (job `migrations`), validation version sur tags
- **Dependabot** (`.github/dependabot.yml`) : mises à jour hebdomadaires npm + GitHub Actions (minor/patch uniquement, majeures ignorées)

## Documentation

Carte complète par public : [docs/README.md](docs/README.md). Pour contribuer (setup, branches, checklist de PR, ADR) : [CONTRIBUTING.md](CONTRIBUTING.md) — ses règles valent pour les agents comme pour les humains.

| Document | Contenu |
|---|---|
| [DAT](docs/dat.md) | Dossier d'architecture technique — vue d'ensemble, synthèse des autres documents |
| [Architecture](docs/architecture.md) | Structure, patterns, conventions |
| [Base de données](docs/database.md) | Schéma Prisma, modèles, relations |
| [API](docs/api.md) | Conventions de l'API ; référence des endpoints générée dans `docs/openapi.json` (Swagger UI `/plateforme/api`, ADR-0023) |
| [Authentification](docs/auth.md) | NextAuth, OAuth, RBAC, permissions |
| [Déploiement](docs/deploiement/README.md) | Guide d'opérateur : première installation, release, rollback, variables d'environnement, cron, sauvegardes, runbooks (remplace `docs/production.md`, devenu un renvoi) |
| [Recette](docs/staging.md) | Environnement de recette (workflow Deploy Staging) |
| [Environnement de dev](docs/dev-onboarding.md) | Setup conteneurisé, jeu de données fictif, connexion sans Google OAuth |
| [Tests E2E](docs/e2e.md) | Harnais Playwright : navigation par rôle, accessibilité, comptes de dev |
| [Roadmap](docs/roadmap.md) | Évolutions prévues |
| [ADR](docs/adr/README.md) | Décisions architecturales structurantes (Architecture Decision Records) |

## Setup local

Parcours conteneurisé sans OAuth Google (`npm run dev:up`) et guide complet : [CONTRIBUTING.md](CONTRIBUTING.md#2-installer-lenvironnement). Parcours classique :

Prérequis : Node.js 22, Docker.

```bash
# 1. Installer les dependances
npm install

# 2. Demarrer MariaDB
docker-compose up -d

# 3. Copier les variables d'environnement et les remplir
cp .env.example .env
# Variables requises : AUTH_SECRET, GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, DATABASE_URL

# 4. Initialiser la base de donnees
npm run db:migrate
npm run db:seed

# 5. Lancer en developpement
npm run dev
```

## Workflow contributeur

### Spec-Driven Development

Les fonctionnalités non triviales sont spécifiées avant d'être codées. Le flux :

```
/specify <description>  →  /plan  →  /tasks  →  /implement
     spec.md                plan.md   tasks.md    code + PR
```

- Les specs vivent dans `specs/NNN-nom-feature/` (voir `specs/README.md`).
- `specs/constitution.md` = principes non-négociables que toute spec/plan/implementation respecte.
- La `spec.md` décrit QUOI/POURQUOI (aucune technique) ; le `plan.md` décrit COMMENT ; le `tasks.md` découpe.
- Un fix trivial ne nécessite pas de spec.

### Conventions de branches

| Préfixe | Usage |
|---|---|
| `feat/<nom>` | Nouvelle fonctionnalité |
| `fix/<nom>` | Correction de bug |
| `chore/<nom>` | Maintenance (release, deps, config) |

Ne jamais pusher directement sur `main`.

### Séquence pour une feature

```bash
git checkout -b feat/ma-feature
# ... developpement ...
npm run typecheck && npm run lint && npm run test
# Ouvrir une PR vers main — CI doit passer avant de merger
```

### Séquence de release

Aucune PR de release : le numéro se déduit des commits (Conventional Commits, règle 16).

```bash
# 1. Chaque PR visible complète la section « ## [Non publié] » du CHANGELOG.md
# 2. Release : Actions -> Release -> Run workflow (branche main) ; « Simulation » pour seulement
#    voir la prochaine version. semantic-release ecrit la version (package.json, package-lock.json),
#    deplace « Non publié » sous « ## [vX.Y.Z] - date » (notes generees si elle est vide),
#    committe « chore: release vX.Y.Z » sur main, pousse le tag avec RELEASE_TOKEN (CI du tag
#    puis Deploy) et cree la GitHub Release.
```

### Features longues (multi-PR)

Créer une branche `feat/X` comme base. Les sous-features ouvrent des PRs vers `feat/X`. Une seule PR finale `feat/X` → `main`.

## Pièges connus

1. **`next-env.d.ts` regenere automatiquement** — ce fichier change à chaque `npm run dev`. Si `git pull` bloque à cause de lui :
   ```bash
   git stash && git pull && git stash drop
   ```

2. **`await params` obligatoire** — dans les route handlers Next.js 15+, `params` est une `Promise`. Toujours `const { id } = await params` (jamais destructuring direct).

3. **`Modal` : prop `open` pas `isOpen`** — `<Modal open onClose={...}>` — voir `src/components/ui/Modal.tsx` avant d'utiliser un composant UI.

4. **`Button` : pas de prop `loading`** — utiliser `disabled={isLoading}` avec un texte conditionnel.

5. **Imports Prisma** — les types enum (ex. `Role`) viennent de `@/generated/prisma/client`, pas de `@prisma/client`.

6. **`rolePermissions` est la seule matrice** — `src/lib/permissions.ts` (`hasPermission`) a été supprimé. Utiliser `rolePermissions` de `@/lib/registry`.

7. **Conflits de migration** — si deux branches modifient `schema.prisma`, rebaser sur `main` avant `npm run db:migrate` pour éviter des conflits de fichiers de migration.

8. **Adresses d'écran** (spec 092, lot 4) — jamais en dur : `paths.*` (`src/lib/paths.ts`), y
   compris dans un lien absolu (`${origine}${paths.x()}`) ; le cliquet `no-screen-literals.test.ts`
   refuse sinon. Une ancienne adresse n'est ajoutée qu'à la table fixe `src/lib/legacy-paths.ts`
   (jamais de joker, jamais une adresse publique). Une page sortie de `/admin` porte sa propre garde
   (`moved-admin-guards.test.ts`).

## Règles pour les agents IA

1. **Lire avant d'écrire** : toujours lire un fichier existant avant de le modifier
2. **Suivre les patterns existants** : utiliser les helpers (`requireAuth`, `successResponse`, etc.)
3. **Valider avec TypeScript** : exécuter `npm run typecheck` après les modifications
4. **await params** : dans les route handlers Next.js 15, les params sont des Promise
5. **Composants UI** : vérifier `src/components/ui/` avant de créer un nouveau composant
6. **Pas de sur-ingénierie** : faire le minimum nécessaire pour la fonctionnalité demandée
7. **Erreurs** : utiliser `ApiError` pour les erreurs métier, Zod pour la validation
8. **Permissions** : toujours protéger les routes API avec `requireAuth()`, `requireChurchPermission()`
   ou `requireCurrentChurchPermission()` — jamais de contrôle de permission sans église cible
9. **Migrations** : toujours créer une migration Prisma (`prisma migrate dev`) au lieu de `db push` pour tout changement de schéma
10. **Permissions dans le code** : utiliser `rolePermissions` de `@/lib/registry`. Modifier les
    droits d'un rôle se fait dans le manifeste du module (`src/modules/*/manifest.ts`) ; la
    matrice figée de `src/core/__tests__/permissions.test.ts` et le tableau ci-dessus doivent
    être mis à jour dans le même commit
11. **Imports modules** : `src/app/` ne peut importer depuis un module que via son index (`@/modules/X`), ses gardes (`@/modules/X/auth`) ou ses schémas purs (`@/modules/X/schemas`) — pas d'autres chemins internes
12. **Frontières modules** : vérifier `npm run lint:boundaries` après tout ajout de dépendance entre modules
13. **ADR** : toute décision architecturale/structurante (cross-module, difficile à revenir en arrière, choix de stack ou de pattern durable) est documentée dans `docs/adr/` — voir `docs/adr/README.md` pour la distinguer d'une décision de `plan.md` (portée à une seule feature)
14. **Surface HTTP des modules** (ADR-0012) : toute nouvelle page ou route API doit être déclarée
    dans le `routes` du manifeste de son module (`authenticated`/`api`/`public`, avec `method` si
    la route publique n'est ouverte que sur une méthode) — ou dans `NOYAU_ROUTES` de
    `src/lib/module-routes.ts` si elle ne relève d'aucun module. Sans déclaration, le proxy la
    traite comme absente de l'instance (404) ; `routes-exhaustivite.test.ts` échoue si un
    `route.ts`/`page.tsx` réel n'est couvert par aucun préfixe ou par plusieurs à la fois
15. **Contrat d'API** (ADR-0023) : toute route API a un `contract.ts` voisin, pur (zod,
    `@/lib/openapi/contract`, `@/generated/prisma/enums`, `@/modules/*/schemas`, autres
    contrats). Les schémas Zod des corps y sont déclarés et importés par `route.ts` ; `contract =
    defineContract({...})` décrit chaque méthode (accès, paramètres, corps, réponse, règles
    métier). Après tout ajout ou changement de route ou de contrat : `npm run openapi` et commiter
    `docs/openapi.json` — `openapi.test.ts` échoue sinon. `docs/api.md` ne liste plus les endpoints
16. **Messages de commit** (CONTRIBUTING.md § 6) : Conventional Commits **obligatoire**, refusé
    sinon par le hook `commit-msg` et par le job CI `commitlint` (`commitlint.config.mjs`) :
    `<type>(<portée>): <sujet>`, type parmi `feat`, `fix`, `perf`, `refactor`, `docs`, `test`,
    `build`, `ci`, `chore`, `style`, `revert`, portée en minuscules, jamais d'espace avant `:`. Le
    titre de PR suit le même format. Le type fixe la version : `feat` → mineure, `fix`/`perf`/
    `chore(deps)` → correctif, `!` ou `BREAKING CHANGE:` → majeure — choisir le type sur l'effet
    pour l'utilisateur. Ne jamais toucher à la version de `package.json` ni contourner le hook
    (`--no-verify`)

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
