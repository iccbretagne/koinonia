import { describe, expect, it } from "vitest";
import { buildSpaces, paletteActions, type NavigationInput } from "@/lib/navigation";
import { paths } from "@/lib/paths";
import { bottomDestinationsV2 } from "../bottom";
import { deadlineText } from "../due";
import { uxV2Active, uxV2Available } from "../flag";
import { effectiveHomeLayout, mergeRoleLayouts, parseHomeLayout } from "../home-layout";
import { buildIntents, searchIntents } from "../intents";
import { buildResponsibilities, MAX_LISTED_DEPARTMENTS, RESPONSIBILITY_ORDER } from "../responsibilities";
import { groupRoster } from "../roster";

const star: NavigationInput = {
  departments: [],
  configLinks: [],
  requestLinks: [{ href: paths.requests(), label: "Mes demandes" }],
  mediaLinks: [{ href: paths.audio(), label: "Audio" }],
  famillesUrl: "https://familles.example",
  hasMyPlanning: true,
  showStarEvents: true,
  hasAnnouncementSheet: true,
  hasAvailability: true,
  hasJobs: true,
  homeHref: paths.accueil(),
};

/** Ministre, responsable d'une équipe d'un autre ministère, STAR et faiseur de disciples. */
const many: NavigationInput = {
  ...star,
  departments: [
    { id: "d1", name: "Accueil", ministryName: "Ordre" },
    { id: "d2", name: "Choristes", ministryName: "Louange" },
  ],
  hasPlanningAccess: true,
  hasMembersAccess: true,
  hasDiscipleship: true,
  hasEventsAccess: true,
  hasAbsences: true,
  hasAccounting: true,
  hasRooms: true,
};

const admin: NavigationInput = {
  ...many,
  departments: Array.from({ length: MAX_LISTED_DEPARTMENTS + 4 }, (_, i) => ({ id: `d${i}`, name: `Équipe ${i}`, ministryName: "Ordre" })),
  configLinks: [
    { href: paths.admin.departments(), label: "Départements" },
    { href: paths.admin.users(), label: "Utilisateurs" },
  ],
  requestLinks: [...(star.requestLinks ?? []), { href: "/demandes/traitement", label: "Traitement des demandes" }],
};

const groupsOf = (input: NavigationInput) => buildResponsibilities(buildSpaces(input), { hasAbsences: input.hasAbsences === true });

describe("drapeau de l'interface 2.0", () => {
  it("est coupé par défaut et suit l'instance puis le choix de l'appareil", () => {
    expect(uxV2Available({})).toBe(false);
    expect(uxV2Available({ UX_V2: "1" })).toBe(false);
    expect(uxV2Available({ UX_V2: "true" })).toBe(true);
    expect(uxV2Available({ NEXT_PUBLIC_UX_V2: "true" })).toBe(true);
    expect(uxV2Active(true, undefined)).toBe(true);
    expect(uxV2Active(true, "classic")).toBe(false);
    expect(uxV2Active(false, undefined)).toBe(false);
  });
});

describe("responsabilités", () => {
  it.each([
    ["STAR", star],
    ["plusieurs fonctions", many],
    ["Admin", admin],
  ])("aucune page de la navigation ne se perd : %s", (_, input) => {
    const shown = new Set(groupsOf(input).flatMap((g) => g.items.map((i) => i.href)));
    const missing = buildSpaces(input)
      .flatMap((s) => s.pages)
      .map((p) => p.href)
      .filter((href) => href !== paths.accueil() && !shown.has(href));
    // Au-delà du nombre affichable, les équipes sont réunies sous « Les plannings ».
    const teams = new Set(input.departments.map((d) => paths.dashboard({ dept: d.id })));
    expect(missing.filter((h) => input.departments.length <= MAX_LISTED_DEPARTMENTS || !teams.has(h))).toEqual([]);
  });

  it("montre un écran une seule fois et tous les blocs d'une personne à plusieurs fonctions", () => {
    const groups = groupsOf(many);
    const hrefs = groups.flatMap((g) => g.items.map((i) => i.href));
    expect(new Set(hrefs).size).toBe(hrefs.length);
    expect(groups.map((g) => g.key)).toEqual(expect.arrayContaining(["service", "departments", "people", "events"]));
  });
});

describe("barre du bas", () => {
  it("garde Accueil et trois cases au plus, sans doublon de libellé", () => {
    for (const input of [star, many, admin]) {
      const items = bottomDestinationsV2(buildSpaces(input), input === star ? ["STAR"] : ["MINISTER", "DEPARTMENT_HEAD", "DISCIPLE_MAKER"]);
      expect(items[0].key).toBe("home");
      expect(items.length).toBeLessThanOrEqual(4);
      expect(new Set(items.map((i) => i.label)).size).toBe(items.length);
    }
  });
});

describe("« Que voulez-vous faire ? »", () => {
  const spaces = buildSpaces(many);
  const intents = buildIntents(spaces, paletteActions({ hasAvailability: true, hasMembersAccess: true, hasAccountingSubmit: true }));

  it("ne propose que ce que la navigation autorise déjà", () => {
    const starSpaces = buildSpaces(star);
    const keys = buildIntents(starSpaces, paletteActions({ hasAvailability: true })).map((i) => i.key);
    expect(keys).not.toContain("addstar");
    expect(keys).not.toContain("teamabsences");
  });

  it.each([
    ["je ne peux pas servir dimanche", "cantserve"],
    ["vacances", "absent"],
    ["remboursement", "refund"],
  ])("comprend « %s »", (query, key) => {
    expect(searchIntents(intents, query).map((i) => i.key)).toContain(key);
  });
});

describe("disposition de l'Accueil", () => {
  it("ignore un réglage illisible et complète un ordre partiel", () => {
    expect(parseHomeLayout("x")).toBeNull();
    const layout = effectiveHomeLayout([], parseHomeLayout({ order: ["events", "inconnu", "events"], hidden: ["shared"] }));
    expect(layout.order[0]).toBe("events");
    expect([...layout.order].sort()).toEqual([...RESPONSIBILITY_ORDER].sort());
    expect(layout.hidden).toEqual(["shared"]);
  });

  it("ne masque un bloc que si tous les rôles de la personne le masquent", () => {
    const a = parseHomeLayout({ order: ["departments"], hidden: ["events", "shared"] });
    const b = parseHomeLayout({ order: ["people"], hidden: ["shared"] });
    expect(mergeRoleLayouts([a, b]).hidden).toEqual(["shared"]);
    expect(mergeRoleLayouts([a, null]).hidden).toEqual([]);
    expect(mergeRoleLayouts([null, b]).order[0]).toBe("people");
  });
});

describe("planning au téléphone", () => {
  it("range les personnes de la plus facile à placer à la moins probable, sans groupe vide", () => {
    const m = (id: string, state: string | null) => ({ id, availability: state ? { state, overdue: false } : null });
    const groups = groupRoster([m("a", "UNAVAILABLE"), m("b", "AVAILABLE"), m("c", null), m("d", "AVAILABLE")]);
    expect(groups.map((g) => [g.key, g.members.map((x) => x.id)])).toEqual([
      ["available", ["b", "d"]],
      ["notAsked", ["c"]],
      ["unavailable", ["a"]],
    ]);
  });

  it("écrit l'échéance à l'heure de Paris", () => {
    const now = new Date("2027-01-02T08:00:00Z");
    expect(deadlineText(new Date("2027-01-16T11:00:00Z"), now)).toBe("avant sam. 16 janv. à 12h");
    expect(deadlineText(new Date("2027-01-01T11:00:00Z"), now)).toBe("date limite passée");
    expect(deadlineText(null, now)).toBe("");
  });
});
