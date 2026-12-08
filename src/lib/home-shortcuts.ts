import {
  BookOpen,
  Bus,
  Calendar,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarPlus,
  ChartColumn,
  ClipboardList,
  FileText,
  HandCoins,
  Headphones,
  HeartHandshake,
  Image,
  Inbox,
  Landmark,
  LayoutGrid,
  ListChecks,
  Mic,
  ShieldCheck,
  Sprout,
  Ticket,
  UserPlus,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import type { Role } from "@/generated/prisma/client";
import {
  ROLE_DESTINATIONS,
  type BottomDestination,
  type DestinationKey,
  type NavSpace,
  type PaletteAction,
  type PaletteActionKey,
} from "@/lib/navigation";
import { paths, SCREEN_META } from "@/lib/paths";
import type { RoleKey } from "@/lib/tour-steps";

/**
 * Raccourcis de l'Accueil (spec 093) : « ce que je fais le plus souvent ici », pour la personne
 * connectée. **Fonction pure** : elle ne décide d'aucun droit. Un raccourci d'écran n'existe que si
 * l'écran est déjà dans la navigation de la personne (`buildSpaces`, mêmes droits que la barre
 * latérale), avec son libellé de navigation ; un raccourci d'action que si la recherche le propose
 * (`paletteActions`), avec le même libellé et la même adresse. Les destinations de la barre du bas
 * et les files non vides du bloc « À traiter » sont retirées ; six au plus.
 */

export const MAX_HOME_SHORTCUTS = 6;

/** Écrans candidats (libellé tiré de la navigation). */
type ScreenShortcutKey =
  | "manageEvents"
  | "access"
  | "reports"
  | "requestQueue"
  | "myRequests"
  | "questionnaires"
  | "calendar"
  | "accountingStats"
  | "giving"
  | "agenda"
  | "myPlanning"
  | "availability"
  | "members"
  | "myRegistrations"
  | "audio"
  | "discipleship"
  | "departmentPlanning"
  | "accountingRequests"
  | "treasury"
  | "shuttle"
  | "care"
  | "serving"
  | "audioProduction"
  | "media"
  | "integration"
  | "ticketing"
  | "bookshop";

export type HomeShortcutKey = ScreenShortcutKey | PaletteActionKey;

export interface HomeShortcut {
  readonly key: HomeShortcutKey;
  readonly href: string;
  readonly label: string;
  readonly description: string;
  readonly icon: LucideIcon;
  /** Geste de la recherche (formulaire d'un écran), pas un écran. */
  readonly action?: boolean;
}

/** Équipes définies par une fonction de département ou un rôle d'objet (calculées par l'Accueil). */
export interface HomeTeams {
  readonly shuttle?: boolean;
  readonly serving?: boolean;
  readonly capture?: boolean;
  readonly media?: boolean;
  readonly integration?: boolean;
  readonly ticketingRole?: boolean;
  readonly campaignManager?: boolean;
  /** Équipe Librairie (spec 097, lot 8d) : membre ou responsable d'un département LIBRAIRIE. */
  readonly bookshop?: boolean;
}

/** File du bloc « À traiter » (clé et compte), telle que `loadTodoQueues` la rend. */
export interface HomeTodoQueue {
  readonly key: string;
  readonly count: number;
}

export interface HomeShortcutsInput {
  /** Navigation de la personne (`buildSpaces`). */
  readonly spaces: readonly NavSpace[];
  /** Actions de la recherche (`paletteActions`). */
  readonly actions: readonly PaletteAction[];
  /** Barre du bas du rôle principal (`bottomDestinations`). */
  readonly bottomBar: readonly BottomDestination[];
  /** Rôles de l'église courante, rôle principal en tête (`rolesByPriority`). */
  readonly roles: readonly Role[];
  readonly teams: HomeTeams;
  /** Files « À traiter » ; seules les files non vides retirent leur écran. */
  readonly todoQueues?: readonly HomeTodoQueue[];
}

interface ScreenTarget {
  /** Chemins de navigation possibles (le premier présent l'emporte), sans paramètre. */
  readonly paths: readonly string[];
  readonly description: string;
  readonly icon: LucideIcon;
}

const SCREENS: Record<Exclude<ScreenShortcutKey, "departmentPlanning" | "audioProduction">, ScreenTarget> = {
  manageEvents: { paths: [paths.admin.events()], description: "Créer, modifier, dupliquer", icon: CalendarDays },
  access: { paths: [paths.admin.access()], description: "Demandes d'accès et rôles", icon: ShieldCheck },
  reports: { paths: [paths.admin.reports()], description: "Saisir et relire les comptes rendus", icon: FileText },
  requestQueue: { paths: [paths.secretariat.requests()], description: "Annonces et demandes reçues", icon: ListChecks },
  myRequests: { paths: [paths.requests()], description: "Annonces, visuels, rendez-vous", icon: Inbox },
  questionnaires: { paths: [paths.collectes()], description: "Remplir ou suivre les questionnaires", icon: ClipboardList },
  calendar: { paths: [paths.events()], description: "Les événements à venir", icon: Calendar },
  accountingStats: { paths: [paths.accounting.stats()], description: "Finances : dépenses et budgets", icon: ChartColumn },
  giving: { paths: [paths.dons()], description: "Page publique et slide de projection", icon: HandCoins },
  agenda: { paths: [paths.agenda()], description: "Rendez-vous des pasteurs", icon: CalendarDays },
  myPlanning: { paths: [paths.planning()], description: "Mes services du mois", icon: CalendarCheck },
  availability: { paths: [paths.disponibilites(), paths.absences()], description: "Réponses et absences", icon: CalendarOff },
  members: { paths: [paths.admin.members()], description: "Fiches des STAR", icon: Users },
  myRegistrations: { paths: [paths.events.mesInscriptions()], description: "Réservations et formulaires", icon: Ticket },
  audio: { paths: [paths.audio()], description: "Réécouter les cultes", icon: Headphones },
  discipleship: { paths: [paths.admin.discipleship()], description: "Relations et appel", icon: Sprout },
  accountingRequests: { paths: [paths.accounting.requests()], description: "Valider et remettre", icon: Wallet },
  treasury: { paths: [paths.accounting.tresorerie()], description: "Comptes, entrées et sorties", icon: Landmark },
  shuttle: { paths: [paths.accounting.navette()], description: "Registre de la navette", icon: Bus },
  care: { paths: [paths.care()], description: "Rendez-vous et suivis", icon: HeartHandshake },
  serving: { paths: [paths.candidatures()], description: "Candidatures au service", icon: UserPlus },
  media: { paths: [paths.media()], description: "Photos, visuels, réseaux sociaux", icon: Image },
  integration: { paths: [paths.integration.welcome(), paths.integration.requests()], description: "Comptage, liens et formulaires du jour", icon: UserRound },
  ticketing: { paths: [paths.billetterie()], description: "Événements, inscriptions, règlements", icon: Ticket },
  bookshop: { paths: [paths.bookshop()], description: "Caisse, catalogue, stock", icon: BookOpen },
};

const ACTION_DESCRIPTIONS: Record<PaletteActionKey, { description: string; icon: LucideIcon }> = {
  declareAbsence: { description: "Prévenir de mon absence", icon: CalendarOff },
  newRequest: { description: "Annonce, visuel, événement", icon: Inbox },
  careRequest: { description: "Rendez-vous avec un pasteur", icon: HeartHandshake },
  newEvent: { description: "Créer un événement de l'église", icon: CalendarPlus },
  newAccountingRequest: { description: "Avance, remboursement, paiement", icon: Wallet },
  treasuryEntry: { description: "Entrée ou sortie d'un compte", icon: Landmark },
};

const ACTION_KEYS: ReadonlySet<string> = new Set(Object.keys(ACTION_DESCRIPTIONS));

/** Tableau de la spec 093, par rôle principal (ordre de priorité). */
export const ROLE_SHORTCUTS: Record<RoleKey, readonly HomeShortcutKey[]> = {
  SUPER_ADMIN: ["newEvent", "manageEvents", "access", "reports", "requestQueue", "myRequests"],
  ADMIN: ["newEvent", "manageEvents", "access", "reports", "requestQueue", "myRequests"],
  SECRETARY: ["newEvent", "reports", "questionnaires", "manageEvents", "myRequests", "calendar"],
  ACCOUNTANT: ["treasuryEntry", "accountingStats", "giving", "myRequests"],
  PASTORAL_CARE_REFERENT: ["agenda", "careRequest", "calendar", "myPlanning"],
  MINISTER: ["declareAbsence", "availability", "newRequest", "newAccountingRequest", "myRequests", "members"],
  DEPARTMENT_HEAD: ["declareAbsence", "availability", "newRequest", "newAccountingRequest", "myRequests", "members"],
  // « Gérer les événements » exige events:manage : jamais produit pour un Reporter seul (plan 093).
  REPORTER: ["manageEvents", "myRequests"],
  DISCIPLE_MAKER: ["calendar", "careRequest", "myPlanning"],
  STAR: ["declareAbsence", "myRegistrations", "audio", "careRequest"],
};

/** Raccourcis d'équipe, dans l'ordre de la spec, chacun avec son équipe. */
export const TEAM_SHORTCUTS: readonly { readonly team: keyof HomeTeams; readonly key: ScreenShortcutKey }[] = [
  { team: "shuttle", key: "shuttle" },
  { team: "serving", key: "serving" },
  { team: "capture", key: "audioProduction" },
  { team: "media", key: "media" },
  { team: "integration", key: "integration" },
  { team: "ticketingRole", key: "ticketing" },
  { team: "campaignManager", key: "questionnaires" },
  { team: "bookshop", key: "bookshop" },
];

/** Destination de la barre du bas d'un rôle secondaire → raccourci. */
const DESTINATION_SHORTCUTS: Partial<Record<DestinationKey, ScreenShortcutKey>> = {
  myPlanning: "myPlanning",
  calendar: "calendar",
  events: "calendar",
  planning: "departmentPlanning",
  people: "members",
  requestQueue: "requestQueue",
  myRequests: "myRequests",
  accountingRequests: "accountingRequests",
  treasury: "treasury",
  shuttle: "shuttle",
  care: "care",
  reports: "reports",
  discipleship: "discipleship",
};

/** File « À traiter » (clé de `loadTodoQueues`) → raccourci vers l'écran de cette file. */
export const QUEUE_SHORTCUTS: Readonly<Record<string, ScreenShortcutKey>> = {
  secretariat: "requestQueue",
  "accounting-validate": "accountingRequests",
  "accounting-pay": "accountingRequests",
  "accounting-justify": "accountingRequests",
  care: "care",
  ticketing: "ticketing",
  campaigns: "questionnaires",
  serving: "serving",
};

function pathOf(href: string): string {
  return href.split("?")[0];
}

function findPage(spaces: readonly NavSpace[], candidates: readonly string[]) {
  for (const path of candidates) {
    for (const s of spaces) {
      const page = s.pages.find((p) => !p.external && pathOf(p.href) === path);
      if (page) return page;
    }
  }
  return null;
}

/** Résout un raccourci dans la navigation ou la recherche de la personne, sinon `null`. */
function resolve(key: HomeShortcutKey, input: HomeShortcutsInput): HomeShortcut | null {
  if (ACTION_KEYS.has(key)) {
    const action = input.actions.find((a) => a.key === key);
    if (!action) return null;
    const { description, icon } = ACTION_DESCRIPTIONS[key as PaletteActionKey];
    return { key, href: action.href, label: action.label, description, icon, action: true };
  }
  if (key === "departmentPlanning") {
    // Grille des départements : l'espace Planning n'existe avec elle que pour `planning:department`.
    const planning = input.spaces.find((s) => s.key === "planning" && s.pages.some((p) => p.deptId));
    return planning
      ? { key, href: planning.href, label: planning.label, description: "Saisir le planning d'un département", icon: LayoutGrid }
      : null;
  }
  if (key === "audioProduction") {
    // Onglet hors navigation : l'espace Audio présent et l'équipe de captation (règle de `requireAudioAccess`).
    const audio = findPage(input.spaces, [paths.audio()]);
    if (!audio || !input.teams.capture) return null;
    return {
      key,
      href: paths.audio.production(),
      label: `${audio.label} · ${SCREEN_META["audio.production"].label}`,
      description: "Déposer et publier les enregistrements",
      icon: Mic,
    };
  }
  const target = SCREENS[key as keyof typeof SCREENS];
  const page = findPage(input.spaces, target.paths);
  return page ? { key, href: page.href, label: page.label, description: target.description, icon: target.icon } : null;
}

/** Candidats dans l'ordre : rôle principal, autres rôles (barre du bas puis ligne), équipes. */
function candidateKeys(input: HomeShortcutsInput): HomeShortcutKey[] {
  const [primary, ...others] = input.roles.length > 0 ? input.roles : (["STAR"] as Role[]);
  const keys: HomeShortcutKey[] = [...(ROLE_SHORTCUTS[primary as RoleKey] ?? [])];
  for (const role of others) {
    for (const d of ROLE_DESTINATIONS[role as RoleKey] ?? []) {
      const k = DESTINATION_SHORTCUTS[d];
      if (k) keys.push(k);
    }
    keys.push(...(ROLE_SHORTCUTS[role as RoleKey] ?? []));
  }
  for (const t of TEAM_SHORTCUTS) if (input.teams[t.team]) keys.push(t.key);
  return keys;
}

/** Raccourcis de l'Accueil (spec 093) : au plus six, sans doublon ni écran déjà à portée. */
export function homeShortcuts(input: HomeShortcutsInput): HomeShortcut[] {
  const barPaths = new Set(input.bottomBar.map((d) => pathOf(d.href)));
  const busy = new Set(
    (input.todoQueues ?? []).filter((q) => q.count > 0).flatMap((q) => (QUEUE_SHORTCUTS[q.key] ? [QUEUE_SHORTCUTS[q.key]] : []))
  );
  const out: HomeShortcut[] = [];
  for (const key of candidateKeys(input)) {
    if (out.length === MAX_HOME_SHORTCUTS) break;
    if (busy.has(key as ScreenShortcutKey) || out.some((s) => s.key === key)) continue;
    const shortcut = resolve(key, input);
    if (!shortcut) continue;
    if (!shortcut.action && barPaths.has(pathOf(shortcut.href))) continue;
    if (out.some((s) => s.href === shortcut.href || (!s.action && !shortcut.action && pathOf(s.href) === pathOf(shortcut.href)))) continue;
    out.push(shortcut);
  }
  return out;
}
