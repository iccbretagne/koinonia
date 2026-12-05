import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Role } from "@/generated/prisma/client";
import { rolePermissions } from "@/lib/registry";
import { bottomDestinations, buildSpaces, paletteActions, type NavigationInput } from "@/lib/navigation";
import { homeShortcuts, MAX_HOME_SHORTCUTS, ROLE_SHORTCUTS, type HomeShortcut, type HomeTeams } from "@/lib/home-shortcuts";
import { paths } from "@/lib/paths";
import type { RoleKey } from "@/lib/tour-steps";

/**
 * Raccourcis de l'Accueil (spec 093). La navigation de chaque profil est dérivée des permissions
 * réelles de ses rôles (`rolePermissions`), avec les mêmes conditions que `loadNavigationInput`
 * pour les entrées utilisées ici ; les équipes sont passées explicitement.
 */

// Gardes d'écran (`PAGE_GATES`) rejouées pour le profil courant.
let current: { perms: Set<string>; teams: HomeTeams } = { perms: new Set(), teams: {} };
const refuse = () => {
  throw new Error("FORBIDDEN");
};
const allow = (ok: boolean | undefined) => (ok ? undefined : refuse());
vi.mock("@/lib/auth", () => ({
  requireChurchPermission: async (perm: string) => allow(current.perms.has(perm)),
  requireSuperAdmin: async () => allow(current.perms.has("church:manage")),
}));
vi.mock("next/navigation", () => ({ forbidden: refuse }));
vi.mock("@/modules/shuttle/auth", () => ({
  requireShuttleAccess: async () => allow(current.perms.has("shuttle:manage") || current.teams.shuttle),
}));
vi.mock("@/modules/treasury/auth", () => ({ requireTreasuryAccess: async () => allow(current.perms.has("treasury:manage")) }));
vi.mock("@/modules/audio/auth", () => ({
  requireAudioAccess: async (perm: string) => allow(current.perms.has(perm) || current.teams.capture),
}));
vi.mock("@/modules/agenda/auth", () => ({ requireAgendaManage: async () => allow(current.perms.has("agenda:manage")) }));
vi.mock("@/modules/serving/auth", () => ({
  requireServingActor: async () => allow(current.perms.has("serving:manage") || current.teams.serving),
}));
vi.mock("@/modules/integration/auth", () => ({
  requireIntegrationAccess: async () => allow(current.perms.has("integration:manage") || current.teams.integration),
  requireIntegrationSettingsAccess: refuse,
}));
vi.mock("@/modules/care/auth", () => ({ requireCareQualify: async () => allow(current.perms.has("care:qualify")) }));

const { enforcePageGate } = await import("@/app/(auth)/page-gates");

const ALL_ROLES = Object.keys(ROLE_SHORTCUTS) as RoleKey[];

function permsOf(roles: readonly Role[]): Set<string> {
  return new Set(roles.flatMap((r) => rolePermissions[r] ?? []));
}

/** Navigation d'un profil : mêmes conditions que `loadNavigationInput` pour ces entrées. */
function navFor(roles: readonly Role[], teams: HomeTeams = {}, linked = true): NavigationInput {
  const p = permsOf(roles);
  const has = (perm: string) => p.has(perm);
  const link = linked && has("planning:view");
  return {
    homeHref: paths.accueil(),
    departments: has("planning:department") ? [{ id: "d1", name: "Son", ministryName: "Technique" }] : [],
    configLinks: [
      ...(has("access:manage") ? [{ href: paths.admin.access(), label: "Accès & rôles" }] : []),
      ...(has("giving:manage") ? [{ href: paths.dons(), label: "Page de dons" }] : []),
    ],
    requestLinks: [
      { href: paths.requests(), label: "Mes demandes" },
      ...(has("events:manage") && has("planning:view") ? [{ href: paths.secretariat.requests(), label: "Traitement des demandes" }] : []),
    ],
    mediaLinks: [
      ...(has("media:view") || teams.media ? [{ href: paths.media(), label: "Communication & Production" }] : []),
      ...(has("audio:listen") ? [{ href: paths.audio(), label: "Audio" }] : []),
    ],
    agendaLinks: [
      ...(has("agenda:view") ? [{ href: paths.agenda(), label: "Agenda des pasteurs" }] : []),
      ...(has("care:qualify") || has("care:view") ? [{ href: paths.care(), label: "Suivi pastoral" }] : []),
    ],
    integrationLinks: has("integration:manage") || teams.integration ? [{ href: paths.integration.requests(), label: "Dossiers d'intégration" }] : [],
    servingLinks: has("serving:manage") || teams.serving ? [{ href: paths.candidatures(), label: "Candidatures" }] : [],
    hasDiscipleship: has("discipleship:view"),
    hasAccounting: has("accounting:view"),
    hasAccountingManage: has("accounting:manage"),
    hasAccountingStats: has("accounting:stats"),
    hasShuttle: has("shuttle:manage") || teams.shuttle,
    hasTreasury: has("treasury:manage"),
    hasTicketing: has("ticketing:manage") || teams.ticketingRole,
    hasCampaigns: has("campaigns:manage") || teams.campaignManager,
    hasEventsAccess: has("events:view"),
    hasEventsManage: has("events:manage"),
    hasPlanningAccess: has("planning:department"),
    hasMembersAccess: has("members:view"),
    hasReports: has("reports:view"),
    hasMyPlanning: link,
    showStarEvents: has("planning:view") && !has("events:view"),
    hasAvailability: link,
    hasAbsences: has("absences:view"),
    hasCareRequest: has("planning:view"),
    hasAccountingSubmit: has("accounting:submit"),
    myRegistrations: link ? { reservations: true, responses: false } : undefined,
  };
}

interface Profile {
  readonly roles: readonly Role[];
  readonly teams?: HomeTeams;
  readonly linked?: boolean;
  readonly queues?: readonly { key: string; count: number }[];
}

function compute({ roles, teams = {}, linked = true, queues }: Profile) {
  const nav = navFor(roles, teams, linked);
  const spaces = buildSpaces(nav);
  const bottomBar = bottomDestinations(spaces, { role: roles[0] as RoleKey });
  const list = homeShortcuts({ spaces, actions: paletteActions(nav), bottomBar, roles, teams, todoQueues: queues });
  return { list, spaces, bottomBar, nav };
}

const keys = (list: readonly HomeShortcut[]) => list.map((s) => s.key);
const pathOf = (href: string) => href.split("?")[0];

describe("homeShortcuts : rôle principal (tableau de la spec 093)", () => {
  it("Admin : formulaire d'événement, gestion, accès, comptes rendus, file, mes demandes", () => {
    expect(compute({ roles: ["ADMIN"], linked: false }).list.map((s) => s.label)).toEqual([
      "Nouvel événement",
      "Gérer les événements",
      "Accès & rôles",
      "Comptes rendus",
      "Traitement des demandes",
      "Mes demandes",
    ]);
  });

  it("Super Admin : même ligne que l'Admin", () => {
    expect(keys(compute({ roles: ["SUPER_ADMIN"], linked: false }).list).slice(0, 3)).toEqual(["newEvent", "manageEvents", "access"]);
  });

  it("Secrétaire : formulaire d'événement en tête, file et calendrier déjà dans la barre du bas", () => {
    const { list } = compute({ roles: ["SECRETARY"], linked: false });
    expect(keys(list)[0]).toBe("newEvent");
    expect(keys(list)).toContain("reports");
    expect(keys(list)).not.toContain("calendar");
  });

  it("Comptable : saisie de trésorerie, statistiques, page de dons", () => {
    expect(keys(compute({ roles: ["ACCOUNTANT"], linked: false }).list)).toEqual(["treasuryEntry", "accountingStats", "giving", "myRequests"]);
  });

  it("Ministre et Resp. département : absence, disponibilités, nouvelle demande, demande comptable", () => {
    for (const role of ["MINISTER", "DEPARTMENT_HEAD"] as const) {
      expect(keys(compute({ roles: [role] }).list).slice(0, 4)).toEqual(["declareAbsence", "availability", "newRequest", "newAccountingRequest"]);
    }
  });

  it("STAR : absence, inscriptions, audio, rendez-vous", () => {
    expect(keys(compute({ roles: ["STAR"] }).list)).toEqual(["declareAbsence", "myRegistrations", "audio", "careRequest"]);
  });

  it("Reporter : « Gérer les événements » exige events:manage, jamais proposé seul", () => {
    expect(keys(compute({ roles: ["REPORTER"], linked: false }).list)).not.toContain("manageEvents");
  });

  it("Référent soins pastoraux et Faiseur de disciples : seulement ce que leurs droits ouvrent", () => {
    // Ni agenda:view, ni events:view, ni planning:view : leurs candidats n'apparaissent qu'en cumul.
    for (const role of ["PASTORAL_CARE_REFERENT", "DISCIPLE_MAKER"] as const) {
      for (const s of compute({ roles: [role], linked: false }).list) expect(["audio", "myRequests"]).toContain(s.key);
    }
  });
});

describe("homeShortcuts : cumul, équipes, files, modules", () => {
  it("rôles cumulés : le rôle principal d'abord, puis l'autre rôle (sa barre du bas puis sa ligne)", () => {
    const { list } = compute({ roles: ["DEPARTMENT_HEAD", "ACCOUNTANT"] });
    const k = keys(list);
    expect(k.slice(0, 4)).toEqual(["declareAbsence", "availability", "newRequest", "newAccountingRequest"]);
    expect(k.some((x) => ["accountingRequests", "treasury", "shuttle", "treasuryEntry"].includes(x))).toBe(true);
  });

  it("équipes : Navette, Candidatures, Audio · Production, Communication & Production, Dossiers, Billetterie, Questionnaires", () => {
    const teams: HomeTeams = { shuttle: true, serving: true, capture: true, media: true, integration: true, ticketingRole: true, campaignManager: true };
    const { list } = compute({ roles: ["REPORTER"], teams, linked: false });
    const order: string[] = ["shuttle", "serving", "audioProduction", "media", "integration", "ticketing", "questionnaires"];
    const k: string[] = keys(list).filter((x) => order.includes(x));
    expect(k).toEqual(order.filter((x) => k.includes(x)));
    expect(k[0]).toBe("shuttle");
    const audio = list.find((s) => s.key === "audioProduction");
    expect(audio).toMatchObject({ href: paths.audio.production(), label: "Audio · Production" });
  });

  it("équipe Librairie (spec 097, lot 8d) : « Librairie », seulement si la navigation la montre", () => {
    const nav = navFor(["STAR"], {});
    const withBookshop = buildSpaces({ ...nav, hasBookshop: true });
    const list = homeShortcuts({ spaces: withBookshop, actions: [], bottomBar: [], roles: ["STAR"], teams: { bookshop: true } });
    expect(list.find((s) => s.key === "bookshop")).toMatchObject({ href: paths.bookshop(), label: "Librairie" });
    const without = homeShortcuts({ spaces: buildSpaces(nav), actions: [], bottomBar: [], roles: ["STAR"], teams: { bookshop: true } });
    expect(keys(without)).not.toContain("bookshop");
    const notTeam = homeShortcuts({ spaces: withBookshop, actions: [], bottomBar: [], roles: ["STAR"], teams: {} });
    expect(keys(notTeam)).not.toContain("bookshop");
  });

  it("équipe sans son écran dans la navigation : aucun raccourci", () => {
    // Audio · Production exige l'espace Audio ; sans module audio actif, rien.
    const nav = navFor(["STAR"], { capture: true });
    const spaces = buildSpaces({ ...nav, mediaLinks: [] });
    const list = homeShortcuts({ spaces, actions: [], bottomBar: [], roles: ["STAR"], teams: { capture: true } });
    expect(keys(list)).not.toContain("audioProduction");
  });

  it("module désactivé (entrée absente de la navigation) : raccourci absent, jamais inventé", () => {
    const nav = navFor(["ACCOUNTANT"], {}, false);
    const off = { ...nav, hasTreasury: false, hasAccountingStats: false };
    const spaces = buildSpaces(off);
    const list = homeShortcuts({ spaces, actions: paletteActions(off), bottomBar: bottomDestinations(spaces, { role: "ACCOUNTANT" }), roles: ["ACCOUNTANT"], teams: {} });
    expect(keys(list)).not.toContain("treasuryEntry");
    expect(keys(list)).not.toContain("accountingStats");
    expect(keys(list)).not.toContain("treasury");
  });

  it("file « À traiter » non vide : son écran est retiré ; vide, il redevient un raccourci", () => {
    const profile: Profile = { roles: ["ADMIN"], linked: false };
    expect(keys(compute({ ...profile, queues: [{ key: "secretariat", count: 0 }] }).list)).toContain("requestQueue");
    expect(keys(compute({ ...profile, queues: [{ key: "secretariat", count: 3 }] }).list)).not.toContain("requestQueue");
  });

  for (const role of ALL_ROLES) {
    it(`${role} : au plus ${MAX_HOME_SHORTCUTS}, sans doublon, sans « Mon profil », hors barre du bas`, () => {
      const teams: HomeTeams = { shuttle: true, serving: true, capture: true, media: true, integration: true, ticketingRole: true, campaignManager: true };
      const { list, bottomBar } = compute({ roles: [role, ...ALL_ROLES.filter((r) => r !== role)] as Role[], teams });
      expect(list.length).toBeLessThanOrEqual(MAX_HOME_SHORTCUTS);
      expect(new Set(list.map((s) => s.key)).size).toBe(list.length);
      expect(new Set(list.map((s) => s.href)).size).toBe(list.length);
      const barPaths = new Set(bottomBar.map((d) => pathOf(d.href)));
      for (const s of list) {
        expect(pathOf(s.href)).not.toBe(paths.profile());
        if (!s.action) expect(barPaths.has(pathOf(s.href)), `${s.label} est dans la barre du bas`).toBe(false);
      }
    });
  }
});

describe("homeShortcuts : chaque adresse s'ouvre pour son profil", () => {
  const TEAM_CASES: HomeTeams[] = [
    {},
    { shuttle: true, serving: true, capture: true, media: true, integration: true, ticketingRole: true, campaignManager: true },
  ];

  beforeEach(() => {
    current = { perms: new Set(), teams: {} };
  });

  for (const role of ALL_ROLES) {
    for (const teams of TEAM_CASES) {
      it(`${role}${teams.shuttle ? " avec équipes" : ""} : garde d'écran passée, libellé de navigation ou de la recherche`, async () => {
        const { list, spaces, nav } = compute({ roles: [role], teams });
        current = { perms: permsOf([role]), teams };
        const pages = spaces.flatMap((s) => s.pages);
        const actions = paletteActions(nav);
        for (const s of list) {
          await expect(enforcePageGate(pathOf(s.href), { churchId: "church-1", pastoralView: false }), s.href).resolves.toBeUndefined();
          if (s.action) {
            expect(actions).toContainEqual(expect.objectContaining({ key: s.key, href: s.href, label: s.label }));
          } else if (s.key === "audioProduction") {
            expect(teams.capture).toBe(true);
          } else if (s.key === "departmentPlanning") {
            expect(spaces.find((sp) => sp.key === "planning")).toMatchObject({ href: s.href, label: s.label });
          } else {
            expect(pages).toContainEqual(expect.objectContaining({ href: s.href, label: s.label }));
          }
        }
      });
    }
  }
});
