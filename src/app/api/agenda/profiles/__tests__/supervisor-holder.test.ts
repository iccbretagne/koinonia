import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession, createSession, fakeHasChurchPermission } from "@/__mocks__/auth";

const requireChurchPermission = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
vi.mock("@/lib/auth", () => ({
  requireChurchPermission,
  resolveChurchId: vi.fn().mockResolvedValue("church-1"),
  hasChurchPermission: fakeHasChurchPermission,
}));

const { PATCH, DELETE } = await import("../[id]/route");
const params = { params: Promise.resolve({ id: "prof-1" }) };
const patch = (body: object) => PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify(body) }), params);

describe("titulaire d'un profil pastoral qui supervise une autre église", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireChurchPermission.mockResolvedValue(createAdminSession("church-1"));
    prismaMock.pastoralProfile.findUnique.mockResolvedValue({ name: "P", userId: "u1", email: "p@example.com" });
    prismaMock.pastoralProfile.update.mockResolvedValue({ id: "prof-1" });
    prismaMock.userChurchRole.findFirst.mockResolvedValue({ id: "r" });
    prismaMock.church.count.mockResolvedValue(1);
  });

  it.each([[{ userId: "u2" }], [{ userId: null }], [{ email: "autre@example.com" }]])("Admin d'église refusé : %j", async (body) => {
    expect((await patch(body)).status).toBe(403);
    expect(prismaMock.pastoralProfile.update).not.toHaveBeenCalled();
    expect(prismaMock.church.count).toHaveBeenCalledWith({ where: { supervisorProfileId: "prof-1", id: { not: "church-1" } } });
  });

  it("le nom reste modifiable, titulaire renvoyé à l'identique compris", async () => {
    expect((await patch({ name: "Pasteur", userId: "u1", email: "p@example.com" })).status).toBe(200);
  });

  it("suppression refusée, et ouverte au Super Admin", async () => {
    expect((await DELETE(new Request("http://localhost"), params)).status).toBe(403);
    requireChurchPermission.mockResolvedValue(createSession({ isSuperAdmin: true }));
    expect((await patch({ userId: "u2" })).status).toBe(200);
  });

  it("sans autre église supervisée, l'Admin garde la main", async () => {
    prismaMock.church.count.mockResolvedValue(0);
    expect((await patch({ userId: "u2" })).status).toBe(200);
  });
});
