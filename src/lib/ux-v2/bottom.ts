import { destinationFor, type BottomDestination, type DestinationKey, type NavSpace } from "@/lib/navigation";
import type { RoleKey } from "@/lib/tour-steps";
import { paths } from "@/lib/paths";

/**
 * Barre du bas de l'interface 2.0 (spec 108) : quatre cases au plus, puis « Menu ». « Planning » est
 * toujours la même case : ses propres services **et** ses équipes s'y choisissent en haut de
 * l'écran. La case propre à un rôle se cherche dans **tous** les rôles de la personne, pas
 * seulement le premier. Aucun droit n'en dépend (`destinationFor` lit la navigation).
 */

/** Écran quotidien d'un rôle, proposé avant le reste. */
const ROLE_CASES: readonly { readonly role: RoleKey; readonly keys: readonly DestinationKey[] }[] = [
  { role: "ACCOUNTANT", keys: ["accountingRequests", "treasury"] },
  { role: "SECRETARY", keys: ["requestQueue"] },
  { role: "PASTORAL_CARE_REFERENT", keys: ["care"] },
  { role: "REPORTER", keys: ["reports"] },
  { role: "DISCIPLE_MAKER", keys: ["discipleship"] },
];
const TEAM_ROLES: ReadonlySet<RoleKey> = new Set<RoleKey>(["SUPER_ADMIN", "ADMIN", "MINISTER", "DEPARTMENT_HEAD"]);
const MAX_AFTER_HOME = 3;

function labelled(d: BottomDestination): BottomDestination {
  if (d.key === "requestQueue" || d.key === "myRequests") return { ...d, label: "Demandes" };
  if (d.key === "accountingRequests") return { ...d, label: "Compta" };
  return d;
}

export function bottomDestinationsV2(spaces: readonly NavSpace[], roles: readonly RoleKey[]): BottomDestination[] {
  const team = roles.some((r) => TEAM_ROLES.has(r));
  const own = ROLE_CASES.filter((c) => roles.includes(c.role)).flatMap((c) => c.keys);
  // Qui tient une équipe garde Planning, Calendrier et STAR ; ses autres rôles sont sur l'Accueil.
  const wanted: DestinationKey[] = team
    ? ["planning", "calendar", "people", ...own, "myRequests"]
    : [...own, "planning", "calendar", "myRequests", "people"];

  const out: BottomDestination[] = [];
  for (const key of wanted) {
    if (out.length === MAX_AFTER_HOME) break;
    const d = destinationFor(spaces, key);
    if (d && !out.some((o) => o.href === d.href)) out.push(labelled(key === "people" ? peopleCase(spaces, d) : d));
  }
  const home = destinationFor(spaces, "home");
  return home ? [home, ...out] : out;
}

/** « STAR » mène aux fiches quand la personne les a ; l'espace entier sinon. */
function peopleCase(spaces: readonly NavSpace[], d: BottomDestination): BottomDestination {
  const members = spaces.flatMap((s) => s.pages).find((p) => p.href === paths.admin.members());
  return members ? { key: "people", label: "STAR", href: members.href, icon: d.icon, prefixes: [members.href] } : d;
}
