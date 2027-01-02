import type { DevChurchDef, DevMinistryDef, DevDepartmentDef } from "./dev-structure";
import type { DevUserDef } from "./dev-users";

/**
 * Jeu de données de l'environnement de DÉMO (instance `koinonia-demo`, voir docs/demo.md).
 *
 * Objectif : montrer Koinonia sur des données propres et faciles à raconter.
 * - Structure calquée sur la production (ministères, départements, fonctions système) : ce
 *   sont des libellés d'organisation, jamais des personnes.
 * - Personnes 100 % fictives, **un prénom unique** dans toute la démo (on dit « Sarah »
 *   sans ambiguïté), des noms de famille courts.
 * - **5 à 10 personnes par équipe**, comptes liés compris — vérifié par
 *   `__tests__/demo.test.ts`.
 * - Un compte par profil de la maquette 2.0, au domaine `demo.invalid` : domaine réservé
 *   (RFC 2606), donc jamais un vrai compte Google. « Voir en tant que… »
 *   (`POST /api/auth/demo-login`, `@/lib/demo-session`) n'ouvre que ce domaine.
 *
 * Consommé par `prisma/seed-dev.ts` (`SEED_FIXTURE=demo`, via `active.ts`) et par l'écran
 * « Voir en tant que… » (`/profile/demo`, liste des profils).
 */

export const DEMO_EMAIL_DOMAIN = "demo.invalid";

export const DEMO_CHURCHES: DevChurchDef[] = [
  { key: "demo", name: "ICC Démo", slug: "icc-demo", primaryColor: "#5E17EB" },
  // Petite église secondaire : montre le changement d'église (multi-tenant).
  { key: "demo-nord", name: "ICC Démo Nord", slug: "icc-demo-nord", primaryColor: "#38B6FF" },
];

export const DEMO_MINISTRIES: DevMinistryDef[] = [
  { key: "ordre", churchKey: "demo", name: "Ordre" },
  { key: "croissance", churchKey: "demo", name: "Croissance spirituelle" },
  { key: "louange", churchKey: "demo", name: "Louange" },
  { key: "jeunesse", churchKey: "demo", name: "Jeunesse" },
  { key: "communication", churchKey: "demo", name: "Communication" },
  { key: "coordination", churchKey: "demo", name: "Coordination générale" },
  { key: "nord-coordination", churchKey: "demo-nord", name: "Coordination générale" },
];

export const DEMO_DEPARTMENTS: DevDepartmentDef[] = [
  // Ordre
  { key: "accueil", ministryKey: "ordre", name: "Accueil" },
  { key: "protocole", ministryKey: "ordre", name: "Protocole", function: "PROTOCOLE" },
  { key: "securite", ministryKey: "ordre", name: "Sécurité", function: "SECURITE" },
  { key: "entretien", ministryKey: "ordre", name: "Entretien", function: "ENTRETIEN" },
  { key: "navette", ministryKey: "ordre", name: "Navette", function: "NAVETTE" },
  // Croissance spirituelle
  { key: "integration", ministryKey: "croissance", name: "Intégration", function: "INTEGRATION" },
  { key: "msdp", ministryKey: "croissance", name: "MSDP", function: "MSDP" },
  { key: "sainte-cene", ministryKey: "croissance", name: "Sainte cène" },
  { key: "chambre-haute", ministryKey: "croissance", name: "Chambre haute" },
  // Louange
  { key: "mla", ministryKey: "louange", name: "MLA" },
  // Jeunesse
  { key: "impact-junior", ministryKey: "jeunesse", name: "Impact Junior" },
  { key: "pole-ado", ministryKey: "jeunesse", name: "Pôle ado" },
  // Communication
  { key: "communication", ministryKey: "communication", name: "Communication", function: "COMMUNICATION" },
  { key: "production-media", ministryKey: "communication", name: "Production média", function: "PRODUCTION_MEDIA" },
  { key: "regie-technique", ministryKey: "communication", name: "Régie technique", function: "CAPTATION_AUDIO" },
  { key: "moderation", ministryKey: "communication", name: "Modération", function: "MODERATION" },
  // Coordination générale
  { key: "coordination", ministryKey: "coordination", name: "Coordination" },
  { key: "secretariat", ministryKey: "coordination", name: "Secrétariat", function: "SECRETARIAT" },
  { key: "vie-des-star", ministryKey: "coordination", name: "Vie des STAR", function: "VIE_DES_STAR" },
  { key: "librairie", ministryKey: "coordination", name: "Librairie", function: "LIBRAIRIE" },
  // ICC Démo Nord
  { key: "nord-accueil", ministryKey: "nord-coordination", name: "Accueil" },
  { key: "nord-secretariat", ministryKey: "nord-coordination", name: "Secrétariat", function: "SECRETARIAT" },
];

const demoEmail = (local: string) => `${local}@${DEMO_EMAIL_DOMAIN}`;

/**
 * Un compte par profil de la maquette 2.0. Une entrée = un rôle (comme `DEV_USERS`) : Josué
 * porte deux entrées, c'est le profil « plusieurs responsabilités ».
 * `displayName` est le prénom (salutation de l'Accueil) ; le profil est dans `DEMO_PROFILE_LABELS`.
 */
export const DEMO_USERS: DevUserDef[] = [
  { key: "sarah", email: demoEmail("sarah"), name: "Sarah Lemoine", displayName: "Sarah", role: "STAR", churchKey: "demo", linkedMemberDepartmentKey: "accueil" },
  { key: "lydie", email: demoEmail("lydie"), name: "Lydie Carré", displayName: "Lydie", role: "STAR", churchKey: "demo", linkedMemberDepartmentKey: "librairie" },
  { key: "daniel", email: demoEmail("daniel"), name: "Daniel Roux", displayName: "Daniel", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["regie-technique"] },
  { key: "josue", email: demoEmail("josue"), name: "Josué Marchand", displayName: "Josué", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["protocole", "pole-ado"] },
  // Même compte : faiseur de disciples et berger d'une famille (le seed le prend comme berger).
  { key: "josue-fd", email: demoEmail("josue"), name: "Josué Marchand", displayName: "Josué", role: "DISCIPLE_MAKER", churchKey: "demo", linkedMemberDepartmentKey: "protocole" },
  { key: "esther", email: demoEmail("esther"), name: "Esther Blanc", displayName: "Esther", role: "MINISTER", churchKey: "demo", ministryKey: "ordre" },
  // Même compte : ministre d'un côté, responsable d'une équipe d'un autre ministère, et STAR de cette équipe.
  { key: "esther-resp", email: demoEmail("esther"), name: "Esther Blanc", displayName: "Esther", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["mla"], linkedMemberDepartmentKey: "mla" },
  { key: "ruth", email: demoEmail("ruth"), name: "Ruth Perrin", displayName: "Ruth", role: "PASTORAL_CARE_REFERENT", churchKey: "demo" },
  { key: "priscille", email: demoEmail("priscille"), name: "Priscille Gauthier", displayName: "Priscille", role: "SECRETARY", churchKey: "demo" },
  { key: "matthieu", email: demoEmail("matthieu"), name: "Matthieu Fabre", displayName: "Matthieu", role: "ACCOUNTANT", churchKey: "demo" },
  { key: "paul", email: demoEmail("paul"), name: "Paul Lambert", displayName: "Paul", role: "ADMIN", churchKey: "demo" },
  { key: "elie", email: demoEmail("elie"), name: "Pasteur Élie Moreau", displayName: "Pasteur Élie", role: null, churchKey: "demo", pastoralProfile: true },
  // Responsables des autres départements : chaque équipe a un responsable et, pour
  // certaines, un adjoint (le second déclaré, voir seed-dev.ts).
  { key: "rebecca", email: demoEmail("rebecca"), name: "Rébecca Giraud", displayName: "Rébecca", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["accueil"] },
  { key: "aaron", email: demoEmail("aaron"), name: "Aaron Picard", displayName: "Aaron", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["accueil"] },
  { key: "tabitha", email: demoEmail("tabitha"), name: "Tabitha Renard", displayName: "Tabitha", role: "DEPARTMENT_HEAD", churchKey: "demo", departmentKeys: ["integration"] },
];

/** Libellé du profil sur l'écran « Voir en tant que… » et dans le bandeau. */
export const DEMO_PROFILE_LABELS: Record<(typeof DEMO_PROFILE_KEYS)[number], string> = {
  sarah: "STAR (Accueil)",
  lydie: "STAR de l'équipe Librairie",
  daniel: "Responsable Régie technique",
  josue: "Plusieurs responsabilités",
  esther: "Ministre et responsable",
  ruth: "Soins pastoraux",
  priscille: "Secrétaire",
  matthieu: "Comptable",
  paul: "Admin de l'église",
  elie: "Pasteur",
};

/** Comptes proposés sur l'écran « Voir en tant que… », dans cet ordre (un par profil). */
export const DEMO_PROFILE_KEYS = [
  "sarah",
  "lydie",
  "daniel",
  "josue",
  "esther",
  "ruth",
  "priscille",
  "matthieu",
  "paul",
  "elie",
] as const;

export interface DemoPersonDef {
  firstName: string;
  lastName: string;
  /** Départements de la personne ; le premier est son département principal. */
  departmentKeys: string[];
}

/**
 * Prénoms des personnes de la démo, tous différents, et différents des prénoms déjà
 * employés ailleurs (comptes ci-dessus, personnes inscrites en dur dans seed-dev.ts :
 * Julie, Marc, Camille, Yann, Nathan).
 */
const FIRST_NAMES = [
  "Adèle", "Benjamin", "Chloé", "David", "Éva", "Fabrice", "Gaëlle", "Hugo", "Inès", "Jonas",
  "Karine", "Lucas", "Maëlle", "Noé", "Océane", "Pierre", "Quentin", "Rose", "Simon", "Thaïs",
  "Ulysse", "Victoire", "William", "Yasmine", "Zoé", "Alice", "Bruno", "Clara", "Denis", "Élise",
  "Florian", "Grâce", "Henri", "Irène", "Jérémie", "Laure", "Martin", "Nadia", "Olivier", "Pauline",
  "Raphaël", "Salomé", "Théo", "Valérie", "Xavier", "Agnès", "Bastien", "Céline", "Dorcas", "Emmanuel",
  "Fanny", "Gabriel", "Hélène", "Isaac", "Jeanne", "Kévin", "Léa", "Maxime", "Noémie", "Oscar",
  "Perrine", "Romain", "Sophie", "Tristan", "Vanessa", "Alexis", "Bérénice", "Cédric", "Diane", "Étienne",
  "Flore", "Guillaume", "Hannah", "Ivan", "Judith", "Loïc", "Margot", "Nicolas", "Marine", "Philippe",
  "Rachel", "Samuel", "Tiphaine", "Vincent", "Anaïs", "Baptiste", "Coralie", "Dylan", "Estelle", "Félix",
  "Gisèle", "Hervé", "Isabelle", "Joël", "Lise", "Mathis", "Nina", "Pascale", "Régis", "Sandra",
  "Timothée", "Aurore", "Basile", "Capucine", "Damien", "Elsa", "Francis", "Gwenaëlle", "Jules", "Lou",
  "Mélissa", "Nils", "Norbert", "Rémi", "Solène", "Thomas", "Albane", "Bertrand", "Clémence", "Dimitri",
  "Armand", "Brigitte", "Colette", "Delphine", "Édouard", "Frédéric", "Gilles", "Hortense", "Joachim", "Léon",
];

const LAST_NAMES = [
  "Martin", "Bernard", "Petit", "Durand", "Leroy", "Morel", "Simon", "Laurent", "Michel", "Garcia",
  "David", "Bertin", "Robin", "Colin", "Masson", "Henry", "Riviere", "Noël", "Meyer", "Lucas",
];

/**
 * Effectif de chaque équipe, hors comptes liés. Avec les comptes liés (Sarah à l'Accueil,
 * Lydie à la Librairie, Josué au Protocole) et les personnes à deux départements, chaque
 * équipe reste entre 5 et 10.
 */
const TEAM_SIZES: Record<string, number> = {
  accueil: 8,
  protocole: 5,
  securite: 6,
  entretien: 5,
  navette: 5,
  integration: 6,
  msdp: 6,
  "sainte-cene": 5,
  "chambre-haute": 5,
  mla: 8,
  "impact-junior": 7,
  "pole-ado": 5,
  communication: 5,
  "production-media": 6,
  "regie-technique": 6,
  moderation: 6,
  coordination: 5,
  secretariat: 5,
  "vie-des-star": 5,
  librairie: 5,
  "nord-accueil": 5,
  "nord-secretariat": 5,
};

/**
 * Personnes qui servent aussi dans un second département : le « mix » d'une vraie église
 * (on les retrouve sur deux grilles, c'est ce qui déclenche l'alerte de double service).
 * Clé : département principal, indice de la personne dans ce département.
 */
const SECOND_DEPARTMENTS: { from: string; index: number; also: string }[] = [
  { from: "accueil", index: 0, also: "sainte-cene" },
  { from: "accueil", index: 1, also: "integration" },
  { from: "mla", index: 0, also: "chambre-haute" },
  { from: "mla", index: 1, also: "impact-junior" },
  { from: "regie-technique", index: 0, also: "production-media" },
  { from: "securite", index: 0, also: "navette" },
  { from: "msdp", index: 0, also: "chambre-haute" },
  { from: "communication", index: 0, also: "moderation" },
];

function buildPeople(): DemoPersonDef[] {
  const people: DemoPersonDef[] = [];
  const byDept: Record<string, DemoPersonDef[]> = {};
  let n = 0;
  for (const dept of DEMO_DEPARTMENTS) {
    const size = TEAM_SIZES[dept.key];
    if (size === undefined) throw new Error(`TEAM_SIZES : effectif manquant pour « ${dept.key} »`);
    byDept[dept.key] = [];
    for (let i = 0; i < size; i++) {
      const firstName = FIRST_NAMES[n];
      if (!firstName) throw new Error("FIRST_NAMES : pas assez de prénoms pour la démo");
      const person = { firstName, lastName: LAST_NAMES[n % LAST_NAMES.length], departmentKeys: [dept.key] };
      n++;
      people.push(person);
      byDept[dept.key].push(person);
    }
  }
  for (const s of SECOND_DEPARTMENTS) {
    byDept[s.from][s.index].departmentKeys.push(s.also);
  }
  return people;
}

export const DEMO_PEOPLE: DemoPersonDef[] = buildPeople();
