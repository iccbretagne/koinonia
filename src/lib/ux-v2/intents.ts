import {
  CalendarOff,
  CalendarPlus,
  ClipboardList,
  DoorOpen,
  FileText,
  HandHeart,
  Headphones,
  Inbox,
  KeyRound,
  Landmark,
  ListChecks,
  Megaphone,
  ShieldCheck,
  Sprout,
  UserMinus,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { normalizeText, type NavSpace, type PaletteAction, type PaletteActionKey } from "@/lib/navigation";
import { paths } from "@/lib/paths";

/**
 * « Que voulez-vous faire ? » (interface 2.0, spec 106) : les gestes courants, écrits comme les gens
 * les disent, avec les mots qu'ils tapent. **Fonctions pures, aucun droit** : un geste n'existe que
 * si son écran est déjà dans la navigation de la personne (`buildSpaces`) ou si son action est déjà
 * autorisée par la recherche (`paletteActions`).
 */

export interface Intent {
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  readonly href: string;
  readonly icon: LucideIcon;
  readonly keywords: string;
}

interface IntentDef {
  readonly key: string;
  readonly label: string;
  readonly hint?: string;
  readonly icon: LucideIcon;
  readonly keywords: string;
  /** Écran qui doit être dans la navigation (adresse exacte), ou action déjà autorisée. */
  readonly screen?: string;
  readonly action?: PaletteActionKey;
  /** Adresse ouverte, à défaut l'écran ou l'action. */
  readonly href?: string;
}

const DEFS: readonly IntentDef[] = [
  { key: "absent", label: "Dire que je serai absent", hint: "Une date ou une période", icon: CalendarOff, action: "declareAbsence", keywords: "absence conge vacances indisponible malade voyage pas la periode prevenir servir peux" },
  { key: "available", label: "Répondre pour les prochains cultes", hint: "Je peux, si besoin, je ne peux pas", icon: ListChecks, screen: paths.disponibilites(), keywords: "disponibilite disponible present repondre servir date" },
  { key: "next", label: "Voir quand je sers", hint: "Mon planning", icon: CalendarPlus, screen: paths.planning(), keywords: "planning service prochain dimanche consigne tache equipe quand" },
  { key: "cantserve", label: "Me faire remplacer", hint: "Depuis mon service, « Je ne peux plus »", icon: UserMinus, screen: paths.planning(), keywords: "remplacer remplacement desister desistement annuler empechement servir peux pas" },
  { key: "teamabsences", label: "Voir qui est absent dans l'équipe", icon: Users, screen: paths.admin.members(), href: paths.absences(), keywords: "absence equipe indisponible conges star" },
  { key: "addstar", label: "Trouver ou ajouter un STAR", hint: "Fiches, téléphones, départements", icon: UserPlus, screen: paths.admin.members(), keywords: "membre ajouter nouveau fiche telephone coordonnees contact star equipe" },
  { key: "announce", label: "Demander une annonce ou un visuel", icon: Megaphone, action: "newRequest", keywords: "annonce affiche flyer visuel communication diffusion demande modification planning evenement" },
  { key: "refund", label: "Demander un remboursement ou une avance", icon: Wallet, action: "newAccountingRequest", keywords: "argent facture note frais rembourser depense budget comptabilite paiement achat" },
  { key: "pastor", label: "Demander un rendez-vous avec un pasteur", icon: HandHeart, action: "careRequest", keywords: "pasteur rendez-vous rdv entretien priere conseil parler" },
  { key: "follow", label: "Suivre mes demandes", icon: Inbox, screen: paths.requests(), keywords: "demande statut reponse en cours annonce remboursement" },
  { key: "disciples", label: "Faire l'appel de mes disciples", icon: Sprout, screen: paths.admin.discipleship(), keywords: "discipolat disciple presence appel absent famille" },
  { key: "newcomers", label: "Suivre un nouvel arrivant", icon: HandHeart, screen: paths.integration.requests(), keywords: "integration nouveau arrivant famille accueil dossier berger rejoindre" },
  { key: "care", label: "Confier une demande de rendez-vous pastoral", icon: HandHeart, screen: paths.care(), keywords: "soins pastoraux suivi pastoral rendez-vous rdv pasteur accompagnement" },
  { key: "converts", label: "Suivre les nouveaux convertis", icon: HandHeart, screen: paths.integration.converts(), keywords: "converti salut msdp bapteme suivi" },
  { key: "welcome", label: "Compter les nouveaux du dimanche", icon: ClipboardList, screen: paths.integration.welcome(), keywords: "accueil comptage nouveaux dimanche" },
  { key: "event", label: "Créer un événement", icon: CalendarPlus, action: "newEvent", keywords: "evenement culte reunion priere formation nouveau serie recurrence date" },
  { key: "events", label: "Changer ou prolonger un événement", icon: CalendarPlus, screen: paths.admin.events(), keywords: "evenement modifier deplacer annuler dupliquer serie prolonger date limite departements" },
  { key: "report", label: "Écrire un compte rendu", icon: FileText, screen: paths.admin.reports(), keywords: "compte rendu cr rapport statistiques culte presence chiffres" },
  { key: "queue", label: "Traiter les demandes reçues", icon: ListChecks, screen: paths.secretariat.requests(), keywords: "secretariat demande annonce valider traiter" },
  { key: "room", label: "Réserver une salle", icon: DoorOpen, screen: paths.rooms(), keywords: "salle reservation local creneau libre" },
  { key: "listen", label: "Réécouter un culte", icon: Headphones, screen: paths.audio(), keywords: "audio predication message ecouter enregistrement" },
  { key: "accounting", label: "Traiter les demandes comptables", icon: Wallet, screen: paths.accounting.requests(), keywords: "compta valider payer remise justificatif" },
  { key: "treasury", label: "Enregistrer une entrée ou une sortie d'argent", icon: Landmark, action: "treasuryEntry", keywords: "tresorerie caisse offrande saisie collecte" },
  { key: "access", label: "Accepter une personne ou donner un rôle", icon: ShieldCheck, screen: paths.admin.access(), keywords: "acces role droit compte valider inscription responsable ministre" },
  { key: "departments", label: "Gérer un département", icon: KeyRound, screen: paths.admin.departments(), keywords: "departement equipe responsable adjoint ministere creer" },
];

/** Les gestes de la personne, dans l'ordre du catalogue ; les plannings de ses équipes en tête. */
export function buildIntents(spaces: readonly NavSpace[], actions: readonly PaletteAction[]): Intent[] {
  const hrefs = new Set(spaces.flatMap((s) => s.pages.map((p) => p.href)));
  const byAction = new Map(actions.map((a) => [a.key, a.href]));
  const out: Intent[] = [];
  const departments = spaces.flatMap((s) => s.pages.filter((p) => p.deptId));
  for (const d of departments) {
    out.push({
      key: `plan-${d.deptId}`,
      label: `Planning de l'équipe ${d.label}`,
      hint: d.group,
      href: d.href,
      icon: ClipboardList,
      keywords: `faire planning equipe departement service qui sert placer planifier ${d.label} ${d.group ?? ""}`,
    });
  }
  const general: Intent[] = [];
  for (const def of DEFS) {
    const target = def.action ? byAction.get(def.action) : def.screen && hrefs.has(def.screen) ? def.screen : undefined;
    if (!target) continue;
    // Les fiches STAR ouvrent aussi les absences de l'équipe (même garde côté serveur).
    general.push({ key: def.key, label: def.label, hint: def.hint, icon: def.icon, keywords: def.keywords, href: def.href ?? target });
  }
  // Peu d'équipes : leurs plannings d'abord. Toute l'église : les gestes d'abord.
  return departments.length <= 6 ? [...out, ...general] : [...general, ...out];
}

/** Mots vides d'une question posée comme on parle (« je veux poser une absence »). */
const STOP_WORDS = new Set(
  "je tu il on nous vous veux voudrais vouloir peux pouvoir puis comment ou faire fait fais poser mettre aller voir un une des de du d le la les l mon ma mes ton ta tes son sa ses a au aux en et pour par sur dans qui que quoi est ce c qu s me m te se j ai suis etre avoir dois".split(" ")
);

function stem(word: string): string {
  return word.length > 3 ? word.replace(/(?:es|s|x|e)$/, "") : word;
}

/** Mots utiles de la saisie, sans accents, mots vides ni pluriels. */
export function queryStems(query: string): string[] {
  const words = normalizeText(query).split(/[^a-z0-9]+/).filter(Boolean);
  const useful = words.filter((w) => !STOP_WORDS.has(w));
  return (useful.length > 0 ? useful : words).map(stem);
}

/**
 * Gestes qui répondent à la saisie : ceux qui contiennent le plus de mots d'abord, le libellé
 * comptant plus que les mots-clés. Le dernier mot peut être en cours de frappe.
 */
export function searchIntents(intents: readonly Intent[], query: string): Intent[] {
  const stems = queryStems(query);
  if (stems.length === 0) return [];
  const scored = intents.flatMap((intent, index) => {
    const label = normalizeText(intent.label).split(/[^a-z0-9]+/);
    const extra = normalizeText(`${intent.hint ?? ""} ${intent.keywords}`).split(/[^a-z0-9]+/);
    let hits = 0;
    let score = 0;
    for (const s of stems) {
      const inLabel = label.some((w) => w.startsWith(s));
      if (!inLabel && !extra.some((w) => w.startsWith(s))) continue;
      hits += 1;
      score += inLabel ? 3 : 2;
    }
    return hits === 0 ? [] : [{ intent, hits, score, index }];
  });
  const best = Math.max(0, ...scored.map((s) => s.hits));
  return scored
    .filter((s) => s.hits === best)
    .toSorted((a, b) => b.score - a.score || a.index - b.index)
    .map((s) => s.intent);
}

