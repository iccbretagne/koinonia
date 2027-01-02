import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

/** Vie d'une délégation (spec 106) : code à usage unique, mise en place directe, révocation. */
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/registry", async () => {
  const { ModuleRegistry } = await import("@/core/module-registry");
  const { buildRolePermissions } = await import("@/core/permissions");
  const { allManifests } = await import("@/lib/manifests");
  const r = new ModuleRegistry();
  for (const m of allManifests) r.register(m);
  return { rolePermissions: buildRolePermissions(r), registry: r, delegableCapabilities: r.collectDelegableCapabilities() };
});
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));
const notifyUsers = vi.fn();
vi.mock("@/lib/notifications", () => ({ notifyUsers: (...a: unknown[]) => notifyUsers(...a) }));

const { acceptDelegation, createDelegationCode, createDirectDelegation, previewDelegation, revokeDelegation, updateDelegation } = await import("../services/delegations");

const NOW = new Date("2027-01-02T10:00:00Z");
const LATER = new Date("2027-01-03T09:00:00Z");
const CODE = "ABCDEFGHJKMN";
const d = prismaMock.financeDelegation;
const pending = (o: Record<string, unknown> = {}) => ({
  id: "d1", status: "PENDING", ownerChurchId: "vannes", codeExpiresAt: LATER, capabilities: ["accounting.read"], owner: { name: "Vannes" }, ...o,
});
const live = (o: Record<string, unknown> = {}) => ({
  id: "d1", status: "ACTIVE", ownerChurchId: "vannes", delegateChurchId: "rennes", capabilities: ["accounting.read"], allAccountants: false, members: [{ userId: "compta" }], ...o,
});
const named = { allAccountants: false, memberIds: ["compta"] };

beforeEach(() => {
  vi.resetAllMocks();
  notifyUsers.mockResolvedValue(undefined);
  prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) => fn(prismaMock));
  prismaMock.church.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => ({ name: where.id }));
  prismaMock.userChurchRole.findMany.mockImplementation(async ({ where }: { where: { role: unknown } }) => {
    if (where.role === "ADMIN") return [{ userId: "admin-v", churchId: "vannes" }, { userId: "admin-v2", churchId: "vannes" }, { userId: "admin-r", churchId: "rennes" }];
    return [
      { userId: "compta", role: "ACCOUNTANT", user: { name: "C", displayName: null } },
      { userId: "admin-r", role: "ADMIN", user: { name: "A", displayName: null } },
    ];
  });
  d.create.mockResolvedValue({ id: "d1" });
  d.updateMany.mockResolvedValue({ count: 1 });
});

describe("création du code", () => {
  it("code rendu une fois, empreinte seule en base, droits complétés, Admins prévenus", async () => {
    const res = await createDelegationCode("vannes", ["treasury.write"], "admin-v", NOW);
    expect(res.code).toMatch(/^[A-HJ-KM-NP-Z2-9]{4}(-[A-HJ-KM-NP-Z2-9]{4}){2}$/);
    const { data } = d.create.mock.calls[0][0];
    expect(data.codeHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(data)).not.toContain(res.code.replaceAll("-", ""));
    expect(data.capabilities).toEqual(["treasury.read", "treasury.write"]);
    expect(data.codeExpiresAt).toEqual(new Date("2027-01-03T10:00:00Z"));
    expect(notifyUsers.mock.calls.flatMap((c) => c[0])).toEqual(["admin-v", "admin-v2"]);
    expect(JSON.stringify([logAudit.mock.calls, notifyUsers.mock.calls])).not.toContain(res.code);
  });

  it("droit non délégable : 400", async () => {
    await expect(createDelegationCode("vannes", ["treasury.reopen"], "admin-v", NOW)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("remplace un code en attente, refuse si les comptes sont déjà confiés", async () => {
    d.findUnique.mockResolvedValueOnce({ id: "old", status: "PENDING" });
    await createDelegationCode("vannes", ["accounting.read"], "admin-v", NOW);
    expect(d.update.mock.calls[0][0]).toMatchObject({ where: { id: "old" }, data: { status: "REVOKED", liveKey: null, codeHash: null } });
    d.findUnique.mockResolvedValueOnce({ id: "old", status: "ACTIVE" });
    await expect(createDelegationCode("vannes", ["accounting.read"], "admin-v", NOW)).rejects.toMatchObject({ statusCode: 409 });
  });
});

describe("acceptation", () => {
  it("prend le code une seule fois et prévient les Admins des deux églises et la personne", async () => {
    d.findUnique.mockResolvedValue(pending());
    await acceptDelegation(CODE, "rennes", named, "admin-r", NOW);
    expect(d.updateMany.mock.calls[0][0]).toMatchObject({
      where: { status: "PENDING", codeExpiresAt: { gt: NOW } },
      data: { status: "ACTIVE", delegateChurchId: "rennes", codeHash: null },
    });
    expect(notifyUsers.mock.calls.flatMap((c) => c[0]).sort()).toEqual(["admin-r", "admin-v", "admin-v2", "compta"]);
    expect(logAudit.mock.calls.map((c) => c[0].churchId)).toEqual(["vannes", "rennes"]);
  });

  it("inconnu, expiré, révoqué ou pris entre-temps : même réponse", async () => {
    const messages: string[] = [];
    for (const row of [null, pending({ codeExpiresAt: NOW }), pending({ status: "REVOKED" })]) {
      d.findUnique.mockResolvedValueOnce(row);
      messages.push(await acceptDelegation(CODE, "rennes", named, "admin-r", NOW).then(() => "ok", (e: Error) => e.message));
    }
    d.findUnique.mockResolvedValueOnce(pending());
    d.updateMany.mockResolvedValueOnce({ count: 0 });
    messages.push(await acceptDelegation(CODE, "rennes", named, "admin-r", NOW).then(() => "ok", (e: Error) => e.message));
    expect(new Set(messages)).toEqual(new Set(["Code inconnu, expiré ou déjà utilisé"]));
    expect(prismaMock.financeDelegationMember.createMany).not.toHaveBeenCalled();
  });

  it("refuse sa propre église, une personne qui n'est pas de la compta, et personne", async () => {
    d.findUnique.mockResolvedValue(pending());
    await expect(previewDelegation(CODE, "vannes", NOW)).rejects.toMatchObject({ statusCode: 400 });
    await expect(acceptDelegation(CODE, "rennes", { allAccountants: false, memberIds: ["inconnu"] }, "admin-r", NOW)).rejects.toMatchObject({ statusCode: 400 });
    await expect(acceptDelegation(CODE, "rennes", { allAccountants: false, memberIds: [] }, "admin-r", NOW)).rejects.toMatchObject({ statusCode: 400 });
    expect(d.updateMany).not.toHaveBeenCalled();
  });
});

describe("mise en place directe, changement, fin", () => {
  it("Super Admin : active d'emblée, tous les Admins prévenus", async () => {
    await createDirectDelegation({ ownerChurchId: "vannes", delegateChurchId: "rennes", capabilities: ["accounting.manage"], allAccountants: true, memberIds: [] }, "root", NOW);
    expect(d.create.mock.calls[0][0].data).toMatchObject({ status: "ACTIVE", allAccountants: true, capabilities: ["accounting.read", "accounting.manage"] });
    expect(notifyUsers.mock.calls.flatMap((c) => c[0])).toEqual(expect.arrayContaining(["admin-v", "admin-v2", "admin-r", "compta"]));
  });

  it("changer les droits journalise l'avant et l'après des deux côtés", async () => {
    d.findUnique.mockResolvedValue(live());
    await updateDelegation("d1", { capabilities: ["accounting.manage"] }, "admin-v");
    expect(logAudit).toHaveBeenCalledTimes(2);
    expect(logAudit.mock.calls[0][0].details).toMatchObject({ before: ["accounting.read"], after: ["accounting.read", "accounting.manage"] });
  });

  it("révocation immédiate ; déjà terminée : 404", async () => {
    d.findUnique.mockResolvedValue(live());
    await revokeDelegation("d1", "admin-v", NOW);
    expect(d.updateMany.mock.calls[0][0].data).toMatchObject({ status: "REVOKED", liveKey: null });
    d.findUnique.mockResolvedValue(live({ status: "REVOKED" }));
    await expect(revokeDelegation("d1", "admin-v", NOW)).rejects.toMatchObject({ statusCode: 404 });
  });
});
