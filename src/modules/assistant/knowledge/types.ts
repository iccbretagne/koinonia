/**
 * Format des fiches de la base de connaissances (spec 075).
 *
 * Les fiches fournies avec Koinonia vivent dans ce dossier, versionnées avec l'application ;
 * la base de données ne garde que les ajouts et corrections du Super Admin.
 */

/**
 * Prédicats d'accès résolus côté serveur par la couche `src/app` (jamais déduits du client) :
 * - `linkedStar` : compte lié à une fiche STAR dans l'église courante
 * - `shuttleTeam` : équipe navette (`getShuttleAccess`)
 * - `ticketing` : billetterie visible (`isTicketingVisible`)
 * - `secretariatTeam`, `mediaTeam`, `integrationTeam` : membre d'un département de fonction
 * - `pastoral` : profil pastoral dans l'église courante
 * - `announcementSheet` : lecture de la trame des annonces (`canReadAnnouncementSheet`)
 * - `ticketingSites` : sites d'événement actifs sur l'instance (spec 084, drapeau `TICKETING_SITES_ENABLED`) ; coupés par défaut
 * - `portalEditor`, `portalPublisher` : préparer / publier le portail d'accueil (spec 094)
 * - `guideReader`, `guideEditor` : lire / rédiger le guide du conseiller (`getGuideAccess`, spec 094)
 * - `mediaGallery` : accès à la galerie médias (`requireMediaGalleryAccess`, spec 080)
 */
export const PREDICATES = [
  "linkedStar",
  "shuttleTeam",
  "ticketing",
  "secretariatTeam",
  "mediaTeam",
  "integrationTeam",
  "pastoral",
  "announcementSheet",
  "mediaGallery",
  "ticketingSites",
  /** Équipe Vie des STAR (département de fonction `VIE_DES_STAR`), spec 077. */
  "pvsTeam",
  /** Outil de formulaires : `forms:manage` ou accès délégué, spec 085. */
  "forms",
  /** Gère au moins une campagne de collecte de l'église, ou a `campaigns:manage`, spec 090. */
  "campaignManager",
  /** Prépare le portail d'accueil (`getPortalAccess().edit`, spec 094). */
  "portalEditor",
  /** Publie et retire le portail d'accueil (`getPortalAccess().publish`). */
  "portalPublisher",
  /** Lit le guide du conseiller (`getGuideAccess().read`, spec 094). */
  "guideReader",
  /** Rédige et publie le guide du conseiller (`getGuideAccess().edit`). */
  "guideEditor",
  /** Voit les événements médias photos (`canMediaView`, spec 095). */
  "mediaPhotosViewer",
  /** Crée des événements médias photos (`canMediaUpload`). */
  "mediaPhotosUploader",
  /** Envoie **et** valide des photos (`canMediaUpload` + `canMediaReview`) : ticket d'import. */
  "mediaPhotosImporter",
  /** Accès à la galerie médias (`canMediaGallery`, spec 096) : ticket d'export de photos. */
  "mediaPhotosExporter",
  /**
   * Librairie (spec 097) : capacités résolues par `getBookshopAccess` (rôle **ou** équipe du
   * département de fonction `LIBRAIRIE`, STAR compris). Fiches sans refus : la librairie ne se
   * révèle jamais à qui n'y a pas accès.
   */
  "bookshopView",
  "bookshopSell",
  "bookshopManage",
  "bookshopTreasury",
  "bookshopOrder",
] as const;
export type Predicate = (typeof PREDICATES)[number];

/**
 * Qui reçoit la réponse : `all`, ou au moins un rôle, une permission ou un prédicat. Les rôles
 * s'entendent dans l'église courante ; le Super Admin y a le rôle `SUPER_ADMIN`.
 */
export interface Audience {
  all?: true;
  roles?: readonly string[];
  permissions?: readonly string[];
  predicates?: readonly Predicate[];
}

export type EntryKind = "howto" | "data" | "fixed";

export interface KnowledgeEntry {
  /** « KB-021 », « D02 », ou l'identifiant d'une fiche ajoutée. */
  key: string;
  kind: EntryKind;
  title: string;
  /** Formulation principale puis variantes (fautes et mots familiers compris). */
  questions: readonly string[];
  /** Réponse écrite ; les éléments d'interface entre « ». */
  answer: string;
  href?: string;
  hrefLabel?: string;
  audience: Audience;
  /** Réponse aux autres rôles : qui peut le faire, sans aucune donnée. */
  otherwise?: string;
  /**
   * Module propriétaire : la fiche disparaît s'il est désactivé. Déduit du lien par défaut
   * (table des routes) ; à préciser pour une fiche sans lien.
   */
  module?: string;
  /** Préfixes d'écran où la fiche figure dans les questions fréquentes. */
  screens?: readonly string[];
  /** Fiche `data` : clé du fournisseur de la question de données. */
  dataQuestion?: string;
  /** Origine : fournie avec Koinonia, corrigée ou ajoutée par le Super Admin. */
  origin?: "builtin" | "override" | "custom";
  /** Formulations rattachées par le Super Admin. */
  aliases?: readonly string[];
}

export const ALL: Audience = { all: true };
