import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));

const { isDemoOperator, grantDemoOperator, revokeDemoOperator } = await import("@/lib/demo-operators");

describe("opérateurs de démo", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Super Admin d'office ; jamais un compte de démo, même Super Admin", async () => {
    expect(await isDemoOperator({ email: "sa@example.org", isSuperAdmin: true })).toBe(true);
    expect(await isDemoOperator({ email: "sarah@demo.invalid", isSuperAdmin: true })).toBe(false);
    expect(await isDemoOperator({ email: null, isSuperAdmin: true })).toBe(false);
    expect(prismaMock.demoOperator.findUnique).not.toHaveBeenCalled();
  });

  it("compte désigné : tant que la date de fin n'est pas passée", async () => {
    prismaMock.demoOperator.findUnique.mockResolvedValueOnce({ expiresAt: null } as never);
    expect(await isDemoOperator({ email: "Invite@Example.org", isSuperAdmin: false })).toBe(true);
    expect(prismaMock.demoOperator.findUnique.mock.calls[0][0]).toMatchObject({ where: { email: "invite@example.org" } });
    prismaMock.demoOperator.findUnique.mockResolvedValueOnce({ expiresAt: new Date(Date.now() - 1000) } as never);
    expect(await isDemoOperator({ email: "invite@example.org", isSuperAdmin: false })).toBe(false);
    prismaMock.demoOperator.findUnique.mockResolvedValueOnce(null);
    expect(await isDemoOperator({ email: "inconnu@example.org", isSuperAdmin: false })).toBe(false);
  });

  it("désigne en minuscules, avec fin facultative, et journalise", async () => {
    prismaMock.demoOperator.upsert.mockResolvedValue({ id: "d1" } as never);
    await grantDemoOperator({ email: " Invite@Example.org ", until: "2999-01-31" }, "sa1");
    const arg = prismaMock.demoOperator.upsert.mock.calls[0][0];
    expect(arg.where).toEqual({ email: "invite@example.org" });
    expect(arg.create.expiresAt).toEqual(new Date("2999-01-31T22:59:00.000Z"));
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ userId: "sa1", entityType: "DemoOperator" }));
    await grantDemoOperator({ email: "sans-fin@example.org", until: "" }, "sa1");
    expect(prismaMock.demoOperator.upsert.mock.calls[1][0].create.expiresAt).toBeNull();
  });

  it("refuse un compte de démo, une date passée ou une adresse invalide", async () => {
    await expect(grantDemoOperator({ email: "sarah@demo.invalid" }, "sa1")).rejects.toThrow();
    await expect(grantDemoOperator({ email: "a@example.org", until: "2000-01-01" }, "sa1")).rejects.toThrow();
    await expect(grantDemoOperator({ email: "pas-une-adresse" }, "sa1")).rejects.toThrow();
    expect(prismaMock.demoOperator.upsert).not.toHaveBeenCalled();
  });

  it("retire et journalise", async () => {
    prismaMock.demoOperator.findUnique.mockResolvedValue({ email: "invite@example.org" } as never);
    prismaMock.demoOperator.delete.mockResolvedValue({} as never);
    await revokeDemoOperator("d1", "sa1");
    expect(prismaMock.demoOperator.delete).toHaveBeenCalledWith({ where: { id: "d1" } });
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ action: "DELETE", entityType: "DemoOperator" }));
  });
});
