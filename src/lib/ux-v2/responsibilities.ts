import {
  CalendarDays,
  HandHeart,
  Headphones,
  Landmark,
  Megaphone,
  Server,
  Settings,
  UserRound,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { NavPage, NavSpace, SpaceKey } from "@/lib/navigation";
import { paths } from "@/lib/paths";

/**
 * Navigation de l'interface 2.0 (spec 106) : les mêmes pages que `buildSpaces`, rangées par
 * **responsabilité** de la personne (« ce dont je m'occupe ») au lieu de domaines de données.
 * Fonction pure : elle ne décide d'aucun droit, n'ajoute ni ne retire aucune page
 * (`responsibilities.test.ts` le vérifie) ; elle change l'ordre, le groupe et la phrase
 * d'explication. Une page inconnue d'ici se range selon son espace, jamais perdue.
 */

export type ResponsibilityKey =
  | "service"
  | "departments"
  | "people"
  | "events"
  | "communication"
  | "finances"
  | "shared"
  | "admin"
  | "platform";

/** Ordre de lecture : soi, ses équipes, les personnes, puis l'église. */
export const RESPONSIBILITY_ORDER: readonly ResponsibilityKey[] = [
  "service",
  "departments",
  "people",
  "events",
  "communication",
  "finances",
  "shared",
  "admin",
  "platform",
];

export const RESPONSIBILITY_TITLES: Record<ResponsibilityKey, string> = {
  service: "Mon service",
  departments: "Mes départements",
  people: "Accompagner les personnes",
  events: "Les événements de l'église",
  communication: "Communication et demandes reçues",
  finances: "Les finances",
  shared: "À votre disposition",
  admin: "Réglages de l'église",
  platform: "Plateforme",
};

const ICONS: Record<ResponsibilityKey, LucideIcon> = {
  service: UserRound,
  departments: Users,
  people: HandHeart,
  events: CalendarDays,
  communication: Megaphone,
  finances: Landmark,
  shared: Headphones,
  admin: Settings,
  platform: Server,
};

export interface ResponsibilityItem {
  readonly href: string;
  readonly label: string;
  /** À quoi sert l'écran, en une phrase courte. */
  readonly description?: string;
  readonly external?: boolean;
  readonly badge?: number;
  readonly deptId?: string;
}

export interface Responsibility {
  readonly key: ResponsibilityKey;
  readonly title: string;
  readonly icon: LucideIcon;
  readonly items: readonly ResponsibilityItem[];
  readonly badge?: number;
}

interface Placement {
  readonly group: ResponsibilityKey;
  /** Libellé dans les mots de la personne ; à défaut, celui de la navigation. */
  readonly label?: string;
  readonly description: string;
}

/** Place, libellé et phrase de chaque écran connu. */
const PLACEMENTS: Readonly<Record<string, Placement>> = {
  [paths.planning()]: { group: "service", description: "Mes prochains services et mes consignes" },
  [paths.disponibilites()]: { group: "service", label: "Dire si je suis là", description: "Mes disponibilités et mes absences" },
  [paths.requests()]: { group: "service", description: "Annonces, visuels, remboursements, rendez-vous" },
  [paths.collectes()]: { group: "service", description: "Ceux que je remplis ou que je suis" },
  [paths.events.mesInscriptions()]: { group: "service", description: "Mes réservations et mes formulaires" },
  [paths.events.mesInscriptions({ vue: "formulaires" })]: { group: "service", description: "Mes réservations et mes formulaires" },

  [paths.absences()]: { group: "departments", label: "Absences de l'équipe", description: "Qui n'est pas là, et quand" },
  [paths.admin.members()]: { group: "departments", label: "Les STAR", description: "Fiches et coordonnées des équipes" },
  [paths.candidatures()]: { group: "departments", description: "Ceux qui veulent servir" },

  [paths.pastoral.members()]: { group: "people", description: "Les membres de l'église" },
  [paths.admin.discipleship()]: { group: "people", label: "Mes disciples et l'appel", description: "Relations de discipolat et présences" },
  [paths.care()]: { group: "people", description: "Demandes de rendez-vous à confier et à suivre" },
  [paths.care.notebook()]: { group: "people", description: "Mon carnet, lisible par moi seul" },
  [paths.agenda()]: { group: "people", description: "Les rendez-vous de la semaine" },
  [paths.agenda.schedule()]: { group: "people", label: "Planifier les rendez-vous", description: "Poser les rendez-vous des pasteurs" },
  [paths.integration.welcome()]: { group: "people", description: "Accueillir et compter les nouveaux" },
  [paths.integration.requests()]: { group: "people", description: "Les dossiers d'accueil et les familles" },
  [paths.integration.converts()]: { group: "people", description: "Le suivi après l'appel au salut" },
  [paths.integration.supervision()]: { group: "people", label: "Supervision de l'accueil", description: "Où en est chaque dossier" },
  [paths.integration.suivi()]: { group: "people", description: "Les étapes franchies par chacun" },
  [paths.integration.leaders()]: { group: "people", description: "Les bergers et leurs familles" },
  [paths.integration.stats()]: { group: "people", description: "Les chiffres de l'accueil" },
  [paths.integration.guide()]: { group: "people", description: "Comment accueillir et conseiller" },
  [paths.integration.parametres()]: { group: "people", description: "Délais de relance et étapes" },
  [paths.portail()]: { group: "people", description: "La page publique pour les nouveaux" },

  [paths.events()]: { group: "events", description: "Tout ce qui se passe à l'église" },
  [paths.admin.events()]: { group: "events", label: "Créer et gérer les événements", description: "Cultes, réunions, séries et dates limites" },
  [paths.admin.welcomeDuty()]: { group: "events", description: "Qui accueille, culte par culte" },
  [paths.admin.reports()]: { group: "events", description: "Écrire et relire les comptes rendus" },
  [paths.events.announcementSheets()]: { group: "events", description: "Les annonces à lire au culte" },
  [paths.billetterie()]: { group: "events", description: "Inscriptions, billets et entrées" },
  [paths.formulaires()]: { group: "events", description: "Inscriptions et sondages" },

  [paths.secretariat.requests()]: { group: "communication", label: "Traiter les demandes", description: "Ce que les équipes ont demandé" },
  [paths.media()]: { group: "communication", description: "Photos, visuels et réseaux sociaux" },
  [paths.admin.messages()]: { group: "communication", label: "Écrire à toute l'église", description: "Messages affichés dans l'application" },

  [paths.accounting.requests()]: { group: "finances", description: "Avances, remboursements et paiements" },
  [paths.accounting.stats()]: { group: "finances", description: "Dépenses et budgets" },
  [paths.accounting.navette()]: { group: "finances", description: "Le registre de la navette" },
  [paths.accounting.tresorerie()]: { group: "finances", description: "Caisses, offrandes et remises" },
  [paths.dons()]: { group: "finances", description: "La page publique pour donner" },

  [paths.audio()]: { group: "shared", label: "Réécouter les cultes", description: "Prédications et enregistrements" },
  [paths.rooms()]: { group: "shared", label: "Réserver une salle", description: "Voir les salles libres" },
  [paths.bookshop()]: { group: "shared", description: "Catalogue, caisse et réservations" },
  [paths.jobs()]: { group: "shared", label: "Offres d'emploi", description: "Annonces partagées entre membres" },

  [paths.admin.ministries()]: { group: "admin", description: "Créer et nommer les ministères" },
  [paths.admin.departments()]: { group: "admin", description: "Les équipes et leurs responsables" },
  [paths.admin.departmentFunctions()]: { group: "admin", description: "Quelle équipe traite quoi" },
  [paths.admin.rooms()]: { group: "admin", description: "Les salles et leurs règles" },
  [paths.admin.users()]: { group: "admin", description: "Les comptes de l'église" },
  [paths.admin.access()]: { group: "admin", label: "Accès et rôles", description: "Accepter une personne, donner un rôle" },
  [paths.admin.pastoralProfiles()]: { group: "admin", description: "Pasteurs et assistants" },
  [paths.admin.auditLogs()]: { group: "admin", description: "Qui a modifié quoi" },
};

/** Repli d'une page inconnue : la responsabilité la plus proche de son espace. */
const SPACE_FALLBACK: Record<SpaceKey, ResponsibilityKey> = {
  home: "service",
  planning: "service",
  events: "events",
  pastoral: "people",
  people: "people",
  requests: "service",
  finances: "finances",
  media: "communication",
  resources: "shared",
  admin: "admin",
  platform: "platform",
};

/** Au-delà, les départements tiennent en une entrée : on choisit dans l'écran du planning. */
export const MAX_LISTED_DEPARTMENTS = 6;

export function itemOf(page: NavPage): ResponsibilityItem {
  const placed = PLACEMENTS[page.href];
  return {
    href: page.href,
    label: page.deptId ? `Planning ${page.label}` : (placed?.label ?? page.label),
    description: page.deptId ? "Qui sert, culte par culte" : (placed?.description ?? undefined),
    external: page.external,
    badge: page.badge,
    deptId: page.deptId,
  };
}

/** Titre du bloc des équipes : le nom du département quand il n'y en a qu'un. */
function departmentsTitle(departments: readonly NavPage[]): string {
  if (departments.length === 1) return `Mon équipe · ${departments[0].label}`;
  if (departments.length > MAX_LISTED_DEPARTMENTS) return "Les équipes de l'église";
  return RESPONSIBILITY_TITLES.departments;
}

/**
 * Les responsabilités de la personne. Une personne à plusieurs rôles a simplement plusieurs blocs :
 * aucun rôle n'est « principal », rien n'est caché derrière un autre.
 *
 * `hasAbsences` (`absences:view`, déjà calculé par la navigation) : l'écran « Absences de l'équipe »,
 * jusque-là atteint par un onglet de ses propres disponibilités, a sa ligne dans le bloc des équipes.
 */
export function buildResponsibilities(
  spaces: readonly NavSpace[],
  { hasAbsences = false }: { readonly hasAbsences?: boolean } = {}
): Responsibility[] {
  const groups = new Map<ResponsibilityKey, ResponsibilityItem[]>();
  const push = (key: ResponsibilityKey, item: ResponsibilityItem) => groups.set(key, [...(groups.get(key) ?? []), item]);
  const departments = spaces.flatMap((s) => s.pages.filter((p) => p.deptId));
  const collapsed = departments.length > MAX_LISTED_DEPARTMENTS;

  if (collapsed) {
    push("departments", {
      href: paths.dashboard(),
      label: "Les plannings",
      description: `${departments.length} départements, à choisir dans l'écran`,
    });
  } else {
    for (const d of departments) push("departments", itemOf(d));
  }
  for (const s of spaces) {
    for (const p of s.pages) {
      if (p.deptId) continue;
      push(PLACEMENTS[p.href]?.group ?? SPACE_FALLBACK[s.key], itemOf(p));
    }
  }

  const absences = paths.absences();
  if (hasAbsences && !spaces.some((s) => s.pages.some((p) => p.href === absences))) {
    push("departments", { href: absences, label: PLACEMENTS[absences].label!, description: PLACEMENTS[absences].description });
  }

  return RESPONSIBILITY_ORDER.flatMap((key) => {
    const items = groups.get(key);
    if (!items?.length) return [];
    const badge = items.reduce((n, i) => n + (i.badge ?? 0), 0);
    return [
      {
        key,
        title: key === "departments" && departments.length > 0 ? departmentsTitle(departments) : RESPONSIBILITY_TITLES[key],
        icon: ICONS[key],
        items,
        ...(badge > 0 ? { badge } : {}),
      },
    ];
  });
}
