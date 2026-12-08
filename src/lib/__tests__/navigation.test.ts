import { describe, it, expect } from "vitest";
import {
  bottomDestinations,
  buildBreadcrumb,
  buildSpaces,
  filterByQuery,
  isDestinationActive,
  landingHref,
  normalizeText,
  parentLink,
  resolveActive,
  searchablePages,
  sidebarBlocks,
  type NavigationInput,
  type NavSpace,
  type SidebarBlock,
} from "../navigation";

const FAMILLES = "https://familles.example";

/** Sections telles que `(auth)/layout.tsx` les calcule pour un STAR lié à une fiche. */
const star: NavigationInput = {
  departments: [],
  configLinks: [],
  requestLinks: [{ href: "/demandes/rendez-vous", label: "Demande RDV pastoral" }],
  mediaLinks: [{ href: "/medias/audio", label: "Audio" }],
  agendaLinks: [],
  integrationLinks: [],
  famillesUrl: FAMILLES,
  hasMyPlanning: true,
  showStarEvents: true,
  hasAnnouncementSheet: true,
  hasAvailability: true,
  hasJobs: true,
  homeHref: "/planning",
};

/** Responsable de département : grille par département, STAR, événements. */
const deptHead: NavigationInput = {
  departments: [
    { id: "d1", name: "Choristes", ministryName: "Louange" },
    { id: "d2", name: "Musiciens", ministryName: "Louange" },
  ],
  configLinks: [],
  requestLinks: [{ href: "/demandes", label: "Mes demandes" }],
  mediaLinks: [{ href: "/medias/audio", label: "Audio" }],
  famillesUrl: FAMILLES,
  hasPlanningAccess: true,
  hasMembersAccess: true,
  hasDiscipleship: true,
  hasEventsAccess: true,
  hasAnnouncementSheet: true,
  hasAbsences: true,
  hasAccounting: true,
  hasRooms: true,
  hasJobs: true,
  homeHref: "/planning/departements",
};

/** Admin : tout, dont l'administration, l'agenda pastoral et le suivi pastoral. */
const admin: NavigationInput = {
  ...deptHead,
  configLinks: [
    { href: "/admin/departments", label: "Départements" },
    { href: "/admin/departments/functions", label: "Fonctions dép." },
  ],
  requestLinks: [
    { href: "/demandes", label: "Mes demandes" },
    { href: "/demandes/traitement", label: "Traitement des demandes" },
  ],
  mediaLinks: [
    { href: "/medias", label: "Communication & Production", matchPrefixes: ["/medias", "/communication"] },
    { href: "/medias/audio", label: "Audio" },
  ],
  agendaLinks: [
    { href: "/pastoral/agenda", label: "Vue agenda" },
    { href: "/pastoral/planification", label: "Planification" },
    { href: "/pastoral/suivi", label: "Suivi pastoral" },
  ],
  integrationLinks: [{ href: "/personnes/integration/dossiers", label: "Intégration" }],
  hasEventsManage: true,
  hasReports: true,
  hasAccountingManage: true,
};

function hrefs(input: NavigationInput): string[] {
  return buildSpaces(input).flatMap((s) => s.pages.map((p) => p.href));
}

describe("landingHref", () => {
  it("mène à la page « Aujourd'hui » hors vue pastorale", () => {
    // Spec 055 : la page « Aujourd'hui » est l'accueil de tous les rôles hors vue pastorale.
    expect(landingHref({ isPastoral: false, hasPlanningAccess: true, hasStarPlanning: true })).toBe("/accueil");
    expect(landingHref({ isPastoral: false, hasPlanningAccess: false, hasStarPlanning: true })).toBe("/accueil");
    expect(landingHref({ isPastoral: false, hasPlanningAccess: false, hasStarPlanning: false })).toBe("/accueil");
  });

  it("la vue pastorale arrive aussi sur l'Accueil (tableau pastoral, spec 092 lot 3)", () => {
    expect(landingHref({ isPastoral: true, hasPlanningAccess: true, hasStarPlanning: true })).toBe("/accueil");
  });
});

describe("buildSpaces", () => {
  it("regroupe en espaces dans l'ordre de 10-navigation.md, sans espace vide", () => {
    expect(buildSpaces(admin).map((s) => s.key)).toEqual([
      "home",
      "planning",
      "events",
      "pastoral",
      "people",
      "requests",
      "finances",
      "media",
      "resources",
      "admin",
    ]);
    expect(buildSpaces(star).map((s) => s.key)).toEqual(["home", "planning", "events", "requests", "media", "resources"]);
  });

  it("STAR : aucune grille par département, les liens STAR des événements, le RDV pastoral autonome", () => {
    const links = hrefs(star);
    expect(links).toEqual(
      expect.arrayContaining(["/planning", "/planning/disponibilites", "/evenements", "/evenements/annonces", "/demandes/rendez-vous", "/medias/audio", "/ressources/offres", FAMILLES])
    );
    expect(links.some((h) => h.startsWith("/planning/departements"))).toBe(false);
    expect(links).not.toContain("/personnes/star");
  });

  it("#676 : « Trame des annonces » suit le droit de lecture, pas events:view ni planning:view", () => {
    expect(hrefs({ ...star, hasAnnouncementSheet: false })).not.toContain("/evenements/annonces");
    const reporter: NavigationInput = { ...star, showStarEvents: false, hasEventsAccess: true, hasAnnouncementSheet: false };
    expect(hrefs(reporter)).not.toContain("/evenements/annonces");
    expect(hrefs(reporter)).toContain("/evenements");
  });

  it("conserve chaque lien calculé par le layout (aucune section perdue)", () => {
    const links = hrefs(admin);
    for (const l of [
      ...admin.configLinks,
      ...admin.requestLinks,
      ...admin.mediaLinks,
      ...(admin.agendaLinks ?? []),
      ...(admin.integrationLinks ?? []),
    ]) {
      expect(links).toContain(l.href);
    }
    expect(links).toEqual(
      expect.arrayContaining([
        "/planning/departements?dept=d1",
        "/planning/departements?dept=d2",
        "/personnes/star",
        "/personnes/discipolat",
        "/evenements",
        "/evenements/gestion",
        "/evenements/service-accueil",
        "/evenements/comptes-rendus",
        "/ressources/salles",
        "/ressources/offres",
      ])
    );
  });

  it("range l'agenda pastoral et le suivi pastoral dans l'espace Pastoral", () => {
    const spaces = buildSpaces(admin);
    expect(spaces.find((s) => s.key === "pastoral")?.pages.map((p) => p.href)).toEqual(["/pastoral/agenda", "/pastoral/planification", "/pastoral/suivi"]);
    expect(spaces.find((s) => s.key === "people")?.pages.map((p) => p.href)).not.toContain("/pastoral/suivi");
    expect(spaces.find((s) => s.key === "events")?.pages.map((p) => p.href)).not.toContain("/pastoral/agenda");
  });

  it("conserve les ancres de visite guidée", () => {
    const spaces = buildSpaces(admin);
    const tours = [...spaces.map((s) => s.dataTour), ...spaces.flatMap((s) => s.pages.map((p) => p.dataTour))].filter(Boolean);
    expect(tours).toEqual(
      expect.arrayContaining([
        "sidebar-planning",
        "sidebar-events",
        "sidebar-members",
        "sidebar-service",
        "sidebar-ressources",
        "sidebar-config",
        "sidebar-reports",
        "sidebar-pastoral",
      ])
    );
  });

  it("Familles (site externe) est rangé dans Ressources, jamais dans Personnes", () => {
    const spaces = buildSpaces(star);
    expect(spaces.find((s) => s.key === "people")).toBeUndefined();
    const resources = spaces.find((s) => s.key === "resources")!;
    expect(resources.pages.find((p) => p.href === FAMILLES)?.external).toBe(true);
  });

  it("planning sans département : l'espace reste, avec un message", () => {
    const planning = buildSpaces({ ...deptHead, departments: [], hasAbsences: false }).find((s) => s.key === "planning")!;
    expect(planning.pages).toEqual([]);
    expect(planning.emptyMessage).toBe("Aucun département assigné.");
  });

  it("reporte le compteur des nouvelles offres sur la page et l'espace", () => {
    const resources = buildSpaces({ ...star, jobsUnseenCount: 3 }).find((s) => s.key === "resources")!;
    expect(resources.badge).toBe(3);
    expect(resources.pages.find((p) => p.href === "/ressources/offres")?.badge).toBe(3);
  });

  it("vue pastorale = filtre de la navigation commune (spec 092, lot 3)", () => {
    const spaces = buildSpaces({ ...admin, hasMyPlanning: true, hasAvailability: true, isPastoral: true, homeHref: "/accueil" });
    const links = spaces.flatMap((s) => s.pages.map((p) => p.href));
    expect(spaces[0].href).toBe("/accueil");
    // Lecture pastorale, écrans personnels, Pastoral et Administration.
    expect(links).toEqual(
      expect.arrayContaining([
        "/planning", "/planning/disponibilites", "/evenements", "/evenements/comptes-rendus", "/personnes/mes-membres", "/personnes/discipolat",
        "/demandes", "/finances/demandes", "/medias/audio", "/ressources/offres", "/pastoral/agenda", "/pastoral/suivi", "/admin/departments",
      ])
    );
    // Aucun doublon pastoral ni écran de gestion.
    for (const gone of ["/evenements/gestion", "/evenements/service-accueil", "/demandes/traitement", "/medias", "/personnes/star", "/personnes/integration/dossiers", "/ressources/salles"]) {
      expect(links).not.toContain(gone);
    }
    expect(links.some((h) => h.startsWith("/planning/departements"))).toBe(false);
    expect(links.filter((h) => h === "/personnes/mes-membres")).toHaveLength(1);
  });

  it("vue pastorale : un pasteur également STAR garde Mon planning et Audio", () => {
    const links = buildSpaces({ ...star, isPastoral: true, homeHref: "/accueil" }).flatMap((s) => s.pages.map((p) => p.href));
    expect(links).toEqual(expect.arrayContaining(["/planning", "/medias/audio"]));
  });

  it("vue pastorale : retour à la vue normale ⇒ mêmes espaces que sans profil", () => {
    expect(buildSpaces({ ...admin, isPastoral: false }).map((s) => s.key)).toEqual(buildSpaces(admin).map((s) => s.key));
  });

  it("vue pastorale : demandes comptables en consultation même sans accounting:manage", () => {
    const pastor: NavigationInput = { departments: [], configLinks: [], requestLinks: [{ href: "/demandes", label: "Mes demandes" }], mediaLinks: [], hasAccounting: true, hasEventsAccess: true, hasReports: true, isPastoral: true, homeHref: "/accueil" };
    const spaces = buildSpaces(pastor);
    expect(spaces.find((s) => s.key === "finances")?.pages.map((p) => p.href)).toEqual(["/finances/demandes"]);
    expect(spaces.find((s) => s.key === "events")?.pages.map((p) => p.href)).toEqual(["/evenements", "/evenements/comptes-rendus"]);
  });
});

describe("resolveActive", () => {
  const spaces = buildSpaces(admin);

  it("retient la page la plus spécifique", () => {
    expect(resolveActive(spaces, "/admin/departments/functions")).toEqual({ space: "admin", page: "/admin/departments/functions" });
    expect(resolveActive(spaces, "/medias/reseaux-sociaux")).toEqual({ space: "media", page: "/medias" });
    expect(resolveActive(spaces, "/evenements/abc")).toEqual({ space: "events", page: "/evenements" });
    expect(resolveActive(spaces, "/finances/statistiques")).toEqual({ space: "finances", page: "/finances/demandes" });
    expect(resolveActive(buildSpaces({ ...admin, hasAccountingManage: true, hasAccountingStats: true }), "/finances/statistiques")).toEqual({
      space: "finances",
      page: "/finances/statistiques",
    });
  });

  it("distingue les départements par ?dept", () => {
    expect(resolveActive(spaces, "/planning/departements", "d2")).toEqual({ space: "planning", page: "/planning/departements?dept=d2" });
    expect(resolveActive(spaces, "/planning/departements/statistiques", null)).toEqual({ space: "planning", page: null });
  });

  it("n'allume pas Mon planning sur les événements STAR", () => {
    expect(resolveActive(buildSpaces(star), "/evenements")).toEqual({ space: "events", page: "/evenements" });
  });

  it("l'Accueil ne s'allume que si aucune autre page ne correspond", () => {
    expect(resolveActive(buildSpaces(star), "/planning").space).toBe("planning");
    const accountant = buildSpaces({ ...star, hasMyPlanning: false, homeHref: "/profile" });
    expect(resolveActive(accountant, "/profile").space).toBe("home");
    expect(resolveActive(spaces, "/guide")).toEqual({ space: null, page: null });
  });
});

describe("buildBreadcrumb / parentLink", () => {
  const spaces = buildSpaces(admin);

  it("espace › page, puis la sous-page sur une page de détail", () => {
    expect(buildBreadcrumb(spaces, "/admin/departments")).toEqual([
      { label: "Administration", href: "/admin/departments" },
      { label: "Départements" },
    ]);
    expect(buildBreadcrumb(spaces, "/evenements/e1")).toEqual([
      { label: "Événements", href: "/evenements" },
      { label: "Calendrier de l'église", href: "/evenements" },
      { label: "Planning des STAR" },
    ]);
  });

  it("département : planning › ministère › département", () => {
    expect(buildBreadcrumb(spaces, "/planning/departements", "d1")).toEqual([
      { label: "Planning", href: "/planning/departements" },
      { label: "Louange" },
      { label: "Choristes" },
    ]);
  });

  it("pages de compte hors espaces", () => {
    expect(buildBreadcrumb(spaces, "/profile")).toEqual([{ label: "Mon profil" }]);
    expect(buildBreadcrumb(spaces, "/profile/notifications")).toEqual([
      { label: "Mon profil", href: "/profile" },
      { label: "Notifications" },
    ]);
  });

  it("retour mobile vers la page parente, jamais sur une page d'espace", () => {
    expect(parentLink(spaces, "/evenements/gestion/e1")).toEqual({ href: "/evenements/gestion", label: "Gérer les événements" });
    expect(parentLink(spaces, "/evenements/gestion")).toBeNull();
    expect(parentLink(spaces, "/planning/departements", "d1")).toBeNull();
    expect(parentLink(spaces, "/profile/notifications")).toEqual({ href: "/profile", label: "Mon profil" });
  });
});

describe("bottomDestinations", () => {
  const labels = (input: NavigationInput, role: Parameters<typeof bottomDestinations>[1]["role"]) =>
    bottomDestinations(buildSpaces(input), { role }).map((d) => d.label);

  it("STAR : Mon planning · Calendrier (l'Accueil mène à la même page que Mon planning ; Mes demandes au lot 3)", () => {
    expect(labels(star, "STAR")).toEqual(["Mon planning", "Calendrier"]);
  });

  it("Resp. département : Planning · Événements · Personnes", () => {
    expect(labels(deptHead, "DEPARTMENT_HEAD")).toEqual(["Planning", "Événements", "Personnes"]);
  });

  it("Admin : Accueil · Événements · Personnes · Planning (spec 092, rôle principal)", () => {
    expect(labels({ ...admin, homeHref: "/aujourdhui" }, "ADMIN")).toEqual(["Accueil", "Événements", "Personnes", "Planning"]);
  });

  it("n'invente pas de destination : un espace externe seul ou absent est écarté", () => {
    const reporter: NavigationInput = { ...star, hasMyPlanning: false, hasAbsences: false, hasAvailability: false, showStarEvents: false, hasEventsAccess: true, requestLinks: [], homeHref: "/profile" };
    expect(labels(reporter, "REPORTER")).toEqual(["Accueil", "Calendrier"]);
  });

  it("Comptable : Accueil · Demandes (comptables)", () => {
    const accountant: NavigationInput = { departments: [], configLinks: [], requestLinks: [], mediaLinks: [], hasAccounting: true, hasAccountingManage: true, homeHref: "/profile" };
    expect(labels(accountant, "ACCOUNTANT")).toEqual(["Accueil", "Demandes"]);
  });

  it("vue pastorale : « Mes membres » mène à la page pastorale, comme la barre latérale (spec 092)", () => {
    const spaces = buildSpaces({ ...admin, isPastoral: true, homeHref: "/accueil" });
    const destinations = bottomDestinations(spaces, { role: "ADMIN", isPastoral: true });
    expect(destinations.map((d) => [d.label, d.href])).toEqual([
      ["Accueil", "/accueil"],
      ["Mes membres", "/personnes/mes-membres"],
    ]);
    const sidebar = spaces.flatMap((s) => s.pages).find((p) => p.label === "Mes membres");
    expect(sidebar?.href).toBe("/personnes/mes-membres");
  });

  it("active la destination de l'espace courant", () => {
    const spaces = buildSpaces(deptHead);
    const [planning, agenda] = bottomDestinations(spaces, { role: "DEPARTMENT_HEAD" });
    const active = resolveActive(spaces, "/evenements");
    expect(isDestinationActive(agenda, active, "/evenements")).toBe(true);
    expect(isDestinationActive(planning, active, "/evenements")).toBe(false);
  });
});

describe("recherche de pages", () => {
  it("liste les pages du rôle et les pages de compte, sans doublon", () => {
    const pages = searchablePages(buildSpaces(star));
    const list = pages.map((p) => p.href);
    expect(new Set(list).size).toBe(list.length);
    expect(list).toEqual(expect.arrayContaining(["/planning", "/planning/disponibilites", "/profile", "/guide"]));
  });

  it("trouve les écrans de la librairie autorisés, sans les mettre au menu (spec 097, lot 8d)", () => {
    const bookshopScreens = [
      { href: "/ressources/librairie/caisse", label: "Caisse" },
      { href: "/ressources/librairie/catalogue", label: "Catalogue" },
    ];
    const spaces = buildSpaces({ ...star, hasBookshop: true, bookshopScreens });
    const menu = spaces.flatMap((s) => s.pages).map((p) => p.href);
    expect(menu).not.toContain("/ressources/librairie/caisse");
    const hits = filterByQuery(searchablePages(spaces), "caisse", (p) => `${p.label} ${p.context}`, (p) => p.label);
    expect(hits[0]).toMatchObject({ href: "/ressources/librairie/caisse", context: "Ressources · Librairie" });
    // Sans « Librairie » au menu (module coupé, vue pastorale), ses écrans ne sont pas proposés.
    const off = searchablePages(buildSpaces({ ...star, hasBookshop: false, bookshopScreens })).map((p) => p.href);
    expect(off).not.toContain("/ressources/librairie/caisse");
  });

  it("propose « Installer l'application » dans la recherche (spec 070)", () => {
    const pages = searchablePages(buildSpaces(star));
    const hits = filterByQuery(pages, "installer", (p) => `${p.label} ${p.context}`, (p) => p.label);
    expect(hits.map((p) => p.href)).toContain("/installer");
  });

  it("ignore accents et casse, classe les débuts de libellé en tête", () => {
    expect(normalizeText("Événements")).toBe("evenements");
    const pages = searchablePages(buildSpaces(admin));
    const hits = filterByQuery(pages, "evene", (p) => `${p.label} ${p.context}`, (p) => p.label).map((p) => p.label);
    expect(hits[0]).toBe("Gérer les événements");
    expect(filterByQuery(pages, "fonctions dep", (p) => p.label, (p) => p.label).map((p) => p.href)).toEqual([
      "/admin/departments/functions",
    ]);
  });
});

/** Admin d'une église à plusieurs ministères, avec intégration et administration complètes. */
const fullAdmin: NavigationInput = {
  ...admin,
  departments: [
    { id: "d1", name: "Choristes", ministryName: "Louange" },
    { id: "d2", name: "Musiciens", ministryName: "Louange" },
    { id: "d3", name: "Protocole", ministryName: "Accueil" },
  ],
  configLinks: [
    { href: "/plateforme/eglises", label: "Églises" },
    { href: "/admin/departments", label: "Départements" },
    { href: "/admin/users", label: "Utilisateurs" },
    { href: "/admin/access", label: "Accès & rôles" },
    { href: "/admin/audit-logs", label: "Historique" },
  ],
  integrationLinks: [
    { href: "/personnes/integration/dossiers", label: "Intégration" },
    { href: "/personnes/integration/bergers", label: "Bergers de famille" },
    { href: "/personnes/integration/parcours", label: "Parcours d'intégration" },
  ],
  hasMyPlanning: true,
  hasAvailability: true,
};

function spaceOf(input: NavigationInput, key: NavSpace["key"]): NavSpace {
  return buildSpaces(input).find((s) => s.key === key)!;
}

/** Vue lisible d'un bloc : intitulé, pages (libellés affichés) et ministères. */
function outline(blocks: SidebarBlock[]) {
  return blocks.map((b) => ({
    label: b.label,
    count: b.count,
    pages: b.entries.map((e) => e.label),
    ministries: b.ministries.map((m) => `${m.name}: ${m.entries.map((e) => e.label).join(", ")}`),
  }));
}

describe("sidebarBlocks (sidebar desktop)", () => {
  it("Planning : pages personnelles, puis un bloc Départements rangé par ministère", () => {
    expect(outline(sidebarBlocks(spaceOf(fullAdmin, "planning").pages))).toEqual([
      { label: null, count: undefined, pages: ["Mon planning", "Disponibilités"], ministries: [] },
      { label: "Départements", count: 3, pages: [], ministries: ["Louange: Choristes, Musiciens", "Accueil: Protocole"] },
    ]);
  });

  it("un seul ministère : il est nommé dans l'intitulé, sans rangée intermédiaire", () => {
    expect(outline(sidebarBlocks(spaceOf(deptHead, "planning").pages))).toEqual([
      { label: null, count: undefined, pages: ["Disponibilités"], ministries: [] },
      { label: "Départements · Louange", count: 2, pages: ["Choristes", "Musiciens"], ministries: [] },
    ]);
  });

  it("Événements : un seul bloc « Église » n'affiche pas d'intitulé, « Inscriptions » le fait apparaître", () => {
    expect(outline(sidebarBlocks(spaceOf(admin, "events").pages)).map((b) => [b.label, b.pages])).toEqual([
      [null, ["Calendrier de l'église", "Gérer les événements", "Service d'accueil", "Comptes rendus", "Trame des annonces"]],
    ]);
    expect(outline(sidebarBlocks(spaceOf({ ...admin, hasTicketing: true }, "events").pages)).map((b) => [b.label, b.pages])).toEqual([
      ["Église", ["Calendrier de l'église", "Gérer les événements", "Service d'accueil", "Comptes rendus", "Trame des annonces"]],
      ["Inscriptions", ["Billetterie"]],
    ]);
  });

  it("un espace réduit à un seul bloc n'affiche pas d'intitulé", () => {
    expect(outline(sidebarBlocks(spaceOf(deptHead, "events").pages)).map((b) => [b.label, b.pages])).toEqual([
      [null, ["Calendrier de l'église", "Trame des annonces"]],
    ]);
  });

  it("libellés raccourcis sous l'intitulé « Intégration » seulement", () => {
    const blocks = outline(sidebarBlocks(spaceOf(fullAdmin, "people").pages));
    expect(blocks.map((b) => [b.label, b.pages])).toEqual([
      [null, ["STAR", "Discipolat"]],
      ["Intégration", ["Nouveaux arrivants", "Bergers de famille", "Parcours"]],
    ]);
    // Seul dans son espace, le bloc perd son intitulé et reprend le libellé complet.
    const alone = buildSpaces({ ...star, famillesUrl: null, integrationLinks: [{ href: "/personnes/integration/dossiers", label: "Intégration" }] });
    const people = alone.find((s) => s.key === "people")!;
    expect(outline(sidebarBlocks(people.pages)).map((b) => [b.label, b.pages])).toEqual([[null, ["Intégration"]]]);
  });

  it("Administration : Église, Accès, Suivi ; la liste des églises relève de Plateforme", () => {
    expect(outline(sidebarBlocks(spaceOf(fullAdmin, "admin").pages)).map((b) => [b.label, b.pages])).toEqual([
      ["Église", ["Départements"]],
      ["Accès", ["Utilisateurs", "Accès & rôles"]],
      ["Suivi", ["Historique"]],
    ]);
    expect(spaceOf(fullAdmin, "platform").pages.map((p) => p.href)).toEqual(["/plateforme/eglises"]);
  });
});

describe("panneau « Plus » mobile : données inchangées par la sidebar desktop", () => {
  // Le panneau « Plus » (MoreSheet + NavPageList en taille `touch`) lit libellé, sous-groupe et
  // département de chaque page. Les blocs et libellés de la sidebar desktop passent par des champs
  // à part (`sidebarBlock`, `sidebarLabel`) : ce test échoue si une évolution du desktop modifie
  // ce que voit le mobile.
  it("libellés, sous-groupes et compteurs des pages, espace par espace", () => {
    const mobile = buildSpaces(fullAdmin).map((s) => ({
      space: s.label,
      pages: s.pages.map((p) => [p.label, p.group ?? null, p.deptId ?? null, p.badge ?? null, !!p.external]),
    }));
    expect(mobile).toMatchInlineSnapshot(`
      [
        {
          "pages": [],
          "space": "Accueil",
        },
        {
          "pages": [
            [
              "Mon planning",
              null,
              null,
              null,
              false,
            ],
            [
              "Disponibilités",
              null,
              null,
              null,
              false,
            ],
            [
              "Choristes",
              "Louange",
              "d1",
              null,
              false,
            ],
            [
              "Musiciens",
              "Louange",
              "d2",
              null,
              false,
            ],
            [
              "Protocole",
              "Accueil",
              "d3",
              null,
              false,
            ],
          ],
          "space": "Planning",
        },
        {
          "pages": [
            [
              "Calendrier de l'église",
              null,
              null,
              null,
              false,
            ],
            [
              "Gérer les événements",
              null,
              null,
              null,
              false,
            ],
            [
              "Service d'accueil",
              null,
              null,
              null,
              false,
            ],
            [
              "Comptes rendus",
              null,
              null,
              null,
              false,
            ],
            [
              "Trame des annonces",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Événements",
        },
        {
          "pages": [
            [
              "Vue agenda",
              null,
              null,
              null,
              false,
            ],
            [
              "Planification",
              null,
              null,
              null,
              false,
            ],
            [
              "Suivi pastoral",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Pastoral",
        },
        {
          "pages": [
            [
              "STAR",
              null,
              null,
              null,
              false,
            ],
            [
              "Discipolat",
              null,
              null,
              null,
              false,
            ],
            [
              "Intégration",
              null,
              null,
              null,
              false,
            ],
            [
              "Bergers de famille",
              null,
              null,
              null,
              false,
            ],
            [
              "Parcours d'intégration",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Personnes",
        },
        {
          "pages": [
            [
              "Mes demandes",
              null,
              null,
              null,
              false,
            ],
            [
              "Traitement des demandes",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Demandes",
        },
        {
          "pages": [
            [
              "Demandes comptables",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Finances",
        },
        {
          "pages": [
            [
              "Communication & Production",
              null,
              null,
              null,
              false,
            ],
            [
              "Audio",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Médias",
        },
        {
          "pages": [
            [
              "Salles",
              null,
              null,
              null,
              false,
            ],
            [
              "Offres",
              null,
              null,
              null,
              false,
            ],
            [
              "Familles",
              null,
              null,
              null,
              true,
            ],
          ],
          "space": "Ressources",
        },
        {
          "pages": [
            [
              "Départements",
              null,
              null,
              null,
              false,
            ],
            [
              "Utilisateurs",
              null,
              null,
              null,
              false,
            ],
            [
              "Accès & rôles",
              null,
              null,
              null,
              false,
            ],
            [
              "Historique",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Administration",
        },
        {
          "pages": [
            [
              "Églises",
              null,
              null,
              null,
              false,
            ],
          ],
          "space": "Plateforme",
        },
      ]
    `);
  });
});
