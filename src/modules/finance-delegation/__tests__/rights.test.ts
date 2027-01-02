import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Role } from "@/generated/prisma/client";
import { createSession } from "@/__mocks__/auth";
import { prismaMock } from "@/__mocks__/prisma";

/** Droits délégués (spec 107, ADR-0040) : intersection relue en base, jamais prolongée. */
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/registry", async () => {
  const { ModuleRegistry } = await import("@/core/module-registry");
  const { buildRolePermissions } = await import("@/core/permissions");
  const { allManifests } = await import("@/lib/manifests");
  const r = new ModuleRegistry();
  for (const m of allManifests) r.register(m);
  return { rolePermissions: buildRolePermissions(r), registry: r, delegableCapabilities: r.collectDelegableCapabilities() };
});

const { listSteeredChurches, delegateUserIds, delegationOrigin } = await import("../services/rights");

const as = (role: Role, churchId = "rennes") =>
  createSession({
    id: "u1",
    churchRoles: [{ id: "r", churchId, role, ministryId: null, church: { id: churchId, name: churchId, slug: churchId }, departments: [] }],
  });
const row = (o: Record<string, unknown> = {}) => ({
  id: "d1",
  ownerChurchId: "vannes",
  delegateChurchId: "rennes",
  capabilities: ["accounting.read", "accounting.manage", "treasury.read"],
  allAccountants: false,
  owner: { name: "Vannes" },
  delegate: { name: "Rennes" },
  members: [{ id: "m1" }],
  ...o,
});

beforeEach(() => vi.resetAllMocks());

describe("listSteeredChurches", () => {
  it("personne nommée et Comptable de l'église qui pilote : droits confiés, rien de plus", async () => {
    prismaMock.financeDelegation.findMany.mockResolvedValue([row()]);
    const [s] = await listSteeredChurches(as("ACCOUNTANT"));
    expect(s).toMatchObject({ churchId: "vannes", delegateChurchId: "rennes" });
    expect([...s.capabilities]).toEqual(["accounting.read", "accounting.manage", "treasury.read"]);
    // Seules les délégations actives, au titre d'églises où la personne a un rôle, sont lues.
    expect(prismaMock.financeDelegation.findMany.mock.calls[0][0].where).toMatchObject({ status: "ACTIVE", delegateChurchId: { in: ["rennes"] } });
  });

  it.each(["SECRETARY", "MINISTER", "DEPARTMENT_HEAD", "STAR"] as Role[])("%s nommé par erreur : aucun droit", async (role) => {
    prismaMock.financeDelegation.findMany.mockResolvedValue([row()]);
    expect(await listSteeredChurches(as(role))).toEqual([]);
  });

  it("toute l'équipe compta : le Comptable, mais pas l'Admin s'il n'est pas nommé", async () => {
    prismaMock.financeDelegation.findMany.mockResolvedValue([row({ allAccountants: true, members: [] })]);
    expect(await listSteeredChurches(as("ACCOUNTANT"))).toHaveLength(1);
    expect(await listSteeredChurches(as("ADMIN"))).toEqual([]);
  });

  it("droit inconnu (module désactivé ou retiré) ou liste illisible : jamais ouvert", async () => {
    prismaMock.financeDelegation.findMany.mockResolvedValue([row({ capabilities: ["treasury.reopen", "giving.manage"] })]);
    expect(await listSteeredChurches(as("ACCOUNTANT"))).toEqual([]);
    prismaMock.financeDelegation.findMany.mockResolvedValue([row({ capabilities: "treasury.write" })]);
    expect(await listSteeredChurches(as("ACCOUNTANT"))).toEqual([]);
  });

  it("aucun rôle nulle part : rien n'est lu", async () => {
    expect(await listSteeredChurches(createSession({ churchRoles: [] }))).toEqual([]);
    expect(prismaMock.financeDelegation.findMany).not.toHaveBeenCalled();
  });

  it("non transitif : un rôle dans l'église pilotée n'ouvre pas celle qu'elle pilote elle-même", async () => {
    // « u1 » pilote Vannes depuis Rennes ; Vannes pilote Brest. Brest n'est cherchée qu'au titre de Vannes.
    prismaMock.financeDelegation.findMany.mockResolvedValue([row()]);
    await listSteeredChurches(as("ACCOUNTANT"));
    expect(prismaMock.financeDelegation.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.financeDelegation.findMany.mock.calls[0][0].where.delegateChurchId.in).not.toContain("vannes");
  });
});

describe("delegateUserIds", () => {
  it("ne prévient que les comptes qui exercent réellement le droit", async () => {
    prismaMock.financeDelegation.findFirst.mockResolvedValue({ delegateChurchId: "rennes", capabilities: ["accounting.manage"], allAccountants: true, members: [{ userId: "admin" }, { userId: "parti" }] });
    prismaMock.userChurchRole.findMany.mockResolvedValue([
      { userId: "compta", role: "ACCOUNTANT" },
      { userId: "admin", role: "ADMIN" },
      { userId: "autre-admin", role: "ADMIN" },
      { userId: "parti", role: "STAR" },
    ]);
    expect(await delegateUserIds("vannes", "accounting.manage")).toEqual(["compta", "admin"]);
    expect(await delegateUserIds("vannes", "treasury.write")).toEqual([]);
  });

  it("sans délégation : personne", async () => {
    prismaMock.financeDelegation.findFirst.mockResolvedValue(null);
    expect(await delegateUserIds("vannes", "accounting.manage")).toEqual([]);
  });
});

describe("delegationOrigin", () => {
  const delegation = { id: "d1", delegateChurchId: "rennes", allAccountants: true, members: [] };
  it("nomme l'église d'origine d'un geste délégué, rien pour une personne de l'église", async () => {
    prismaMock.financeDelegation.findFirst.mockResolvedValue(delegation);
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ churchId: "rennes", role: "ACCOUNTANT" }]);
    expect(await delegationOrigin("u1", "vannes")).toEqual({ delegationId: "d1", fromChurchId: "rennes", localRole: false });
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ churchId: "vannes", role: "ADMIN" }, { churchId: "rennes", role: "ACCOUNTANT" }]);
    expect(await delegationOrigin("u1", "vannes")).toBeNull();
  });
  it("garde la trace d'une personne qui a un autre rôle dans l'église (STAR, Ministre…)", async () => {
    prismaMock.financeDelegation.findFirst.mockResolvedValue(delegation);
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ churchId: "vannes", role: "STAR" }, { churchId: "rennes", role: "ACCOUNTANT" }]);
    expect(await delegationOrigin("u1", "vannes")).toEqual({ delegationId: "d1", fromChurchId: "rennes", localRole: true });
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ churchId: "vannes", role: "ACCOUNTANT" }]);
    expect(await delegationOrigin("u1", "vannes")).toBeNull();
  });
});
