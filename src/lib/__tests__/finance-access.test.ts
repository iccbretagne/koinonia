import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, fakeHasChurchPermission } from "@/__mocks__/auth";

/**
 * Pilotage délégué (spec 107, ADR-0040) : église affichée, garde d'onglet, échec fermé, et
 * non-contamination (ADR-0010) — les autres gardes ne voient jamais la délégation.
 */
const session = createSession({
  id: "u1",
  churchRoles: [{ id: "r", churchId: "rennes", role: "ACCOUNTANT", ministryId: null, church: { id: "rennes", name: "R", slug: "r" }, departments: [] }],
});
const cookies = new Map<string, { value: string }>();
let headers = new Headers();
vi.mock("next/headers", () => ({ cookies: async () => cookies, headers: async () => headers }));
const requireChurchPermission = vi.fn(async (permission: string, churchId: string) => {
  if (!(await fakeHasChurchPermission(session, permission, churchId))) throw new Error("FORBIDDEN");
  return session;
});
let current = "rennes";
vi.mock("@/lib/auth", () => ({ requireAuth: async () => session, getCurrentChurchId: async () => current, requireChurchPermission }));
let enabled = true;
vi.mock("@/lib/registry", async () => {
  const { ModuleRegistry } = await import("@/core/module-registry");
  const { buildRolePermissions } = await import("@/core/permissions");
  const { allManifests } = await import("@/lib/manifests");
  const r = new ModuleRegistry();
  for (const m of allManifests) r.register(m);
  return { rolePermissions: buildRolePermissions(r), registry: { has: () => enabled } };
});
let caps: string[] = [];
const listSteeredChurches = vi.fn();
vi.mock("@/modules/finance-delegation", () => ({ listSteeredChurches }));
vi.mock("@/lib/logger", () => ({ logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() } }));
const department = { findMany: vi.fn(async () => [{ id: "nav", ministryId: "m" }]) };
vi.mock("@/lib/prisma", () => ({ prisma: { department, memberUserLink: { findUnique: async () => null }, memberDepartment: { count: async () => 0 } } }));

const access = await import("../finance-access");
const { requireAccountingAccess } = await import("@/modules/accounting/auth");
const { getAccountingPermissions } = await import("@/modules/accounting/services/permissions");
const treasury = await import("@/modules/treasury/auth");
const shuttle = await import("@/modules/shuttle/auth");

const choose = (id: string) => cookies.set(access.FINANCE_CHURCH_COOKIE, { value: id });

beforeEach(() => {
  cookies.clear();
  headers = new Headers();
  current = "rennes";
  enabled = true;
  caps = ["accounting.read", "accounting.manage", "treasury.read", "treasury.write", "treasury.close", "shuttle.read", "shuttle.manage"];
  listSteeredChurches.mockImplementation(async (_s: unknown, owner?: string) =>
    caps.length === 0 || (owner && owner !== "vannes")
      ? []
      : [{ delegationId: "d1", churchId: "vannes", churchName: "Vannes", delegateChurchId: "rennes", delegateChurchName: "Rennes", capabilities: new Set(caps) }]
  );
});

describe("église affichée par l'espace Finances", () => {
  it("par défaut la sienne ; celle choisie si la délégation tient toujours", async () => {
    expect(await access.getFinanceContext(session)).toEqual({ churchId: "rennes", steering: null });
    choose("vannes");
    expect((await access.getFinanceContext(session)).churchId).toBe("vannes");
  });
  it("cookie forgé, délégation révoquée ou autre église courante : retour chez soi", async () => {
    choose("brest");
    expect((await access.getFinanceContext(session)).churchId).toBe("rennes");
    choose("vannes");
    caps = [];
    expect((await access.getFinanceContext(session)).churchId).toBe("rennes");
    caps = ["treasury.read"];
    current = "nantes";
    expect((await access.getFinanceContext(session)).churchId).toBe("nantes");
  });
  it("onglet resté sur une autre église : 412, jamais une écriture au mauvais endroit", async () => {
    choose("vannes");
    headers = new Headers({ [access.FINANCE_CHURCH_HEADER]: "rennes" });
    await expect(access.requireFinanceChurchId(session)).rejects.toMatchObject({ statusCode: 412 });
    headers = new Headers({ [access.FINANCE_CHURCH_HEADER]: "vannes" });
    expect(await access.requireFinanceChurchId(session)).toBe("vannes");
  });
  it("objet d'une église pilotée : son église ; d'une autre : l'église courante (404 à suivre)", async () => {
    expect(await access.financeChurchFor(session, "vannes")).toBe("vannes");
    expect(await access.financeChurchFor(session, "brest")).toBe("rennes");
  });
});

describe("échec fermé", () => {
  it("base en panne ou module désactivé : aucun droit délégué", async () => {
    listSteeredChurches.mockRejectedValue(new Error("db"));
    expect((await access.delegatedCapabilities(session, "vannes")).size).toBe(0);
    enabled = false;
    listSteeredChurches.mockClear();
    expect((await access.delegatedCapabilities(session, "vannes")).size).toBe(0);
    expect(listSteeredChurches).not.toHaveBeenCalled();
  });
});

describe("droits dans l'église pilotée", () => {
  it("pilotage complet : demandes, trésorerie, clôture, navette — jamais la réouverture ni le dépôt", async () => {
    await expect(requireAccountingAccess("accounting:manage", "vannes")).resolves.toBe(session);
    await expect(treasury.requireTreasuryAccess("vannes", "close")).resolves.toMatchObject({ canReopen: false });
    await expect(shuttle.requireShuttleManager("vannes")).resolves.toMatchObject({ manager: true });
    await expect(treasury.requireTreasuryReopen("vannes")).rejects.toThrow("FORBIDDEN");
    expect((await getAccountingPermissions(session, "vannes")).permissions.has("accounting:submit")).toBe(false);
  });
  it("consultation : lire sans écrire, et sans traiter les demandes", async () => {
    caps = ["accounting.read", "treasury.read", "shuttle.read"];
    await expect(requireAccountingAccess("accounting:stats", "vannes")).resolves.toBe(session);
    await expect(requireAccountingAccess("accounting:manage", "vannes")).rejects.toThrow("FORBIDDEN");
    expect((await getAccountingPermissions(session, "vannes")).delegatedReader).toBe(true);
    await expect(treasury.requireTreasuryAccess("vannes", "read")).resolves.toMatchObject({ canWrite: false, canClose: false });
    await expect(treasury.requireTreasuryAccess("vannes")).rejects.toThrow("FORBIDDEN");
    await expect(shuttle.requireShuttleRead("vannes")).resolves.toMatchObject({ manager: false });
    await expect(shuttle.requireShuttleAccess("vannes")).rejects.toThrow("FORBIDDEN");
  });
  it("chaque domaine est indépendant", async () => {
    caps = ["accounting.read", "accounting.manage"];
    await expect(treasury.requireTreasuryAccess("vannes", "read")).rejects.toThrow("FORBIDDEN");
    await expect(shuttle.requireShuttleRead("vannes")).rejects.toThrow("FORBIDDEN");
  });
});

describe("non-contamination (ADR-0010)", () => {
  it.each(["accounting:manage", "accounting:submit", "giving:manage", "members:view", "planning:view", "church:settings", "bookshop:treasury"])(
    "la garde commune refuse toujours %s dans l'église pilotée",
    async (permission) => {
      await expect(requireChurchPermission(permission, "vannes")).rejects.toThrow("FORBIDDEN");
    }
  );
  it("l'assistant et l'Accueil ne voient pas la délégation (getShuttleAccess)", async () => {
    expect(await shuttle.getShuttleAccess(session, "vannes")).toMatchObject({ manager: false, member: false });
  });
  it("l'église pilotée n'ouvre rien dans une troisième église", async () => {
    await expect(requireAccountingAccess("accounting:view", "brest")).rejects.toThrow("FORBIDDEN");
    await expect(treasury.requireTreasuryAccess("brest", "read")).rejects.toThrow("FORBIDDEN");
  });
});
