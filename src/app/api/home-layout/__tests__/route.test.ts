import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession } from "@/__mocks__/auth";
import { ApiError } from "@/lib/api-utils";

const requireChurchPermission = vi.fn();
const logAudit = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireAuth: async () => createAdminSession(),
  getCurrentChurchId: async () => "church-1",
  requireChurchAccess: async () => createAdminSession(),
  requireChurchPermission: (...args: unknown[]) => requireChurchPermission(...args),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: (...args: unknown[]) => logAudit(...args) }));

const { PUT, DELETE } = await import("../route");
const put = (body: unknown) => PUT(new Request("http://localhost/api/home-layout", { method: "PUT", body: JSON.stringify(body) }));
const userId = createAdminSession().user.id;

describe("/api/home-layout", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireChurchPermission.mockResolvedValue(createAdminSession());
    prismaMock.homeLayoutSetting.upsert.mockResolvedValue({ id: "l1" });
  });

  it("enregistre le réglage de l'appelant, jamais celui d'un autre compte", async () => {
    const res = await put({ order: ["events"], hidden: [], userId: "autre" });
    expect(res.status).toBe(200);
    expect(requireChurchPermission).not.toHaveBeenCalled();
    expect(prismaMock.homeLayoutSetting.upsert.mock.calls[0][0].where).toEqual({ churchId_userId: { churchId: "church-1", userId } });
  });

  it("réserve le modèle d'un rôle à church:settings et le journalise", async () => {
    await put({ role: "STAR", order: [], hidden: ["shared"] });
    expect(requireChurchPermission).toHaveBeenCalledWith("church:settings", "church-1");
    expect(logAudit).toHaveBeenCalledOnce();

    requireChurchPermission.mockRejectedValue(new ApiError(403, "Accès refusé"));
    prismaMock.homeLayoutSetting.upsert.mockClear();
    expect((await put({ role: "STAR", order: [], hidden: [] })).status).toBe(403);
    expect(prismaMock.homeLayoutSetting.upsert).not.toHaveBeenCalled();
  });

  it("refuse un bloc inconnu", async () => {
    expect((await put({ order: ["secret"], hidden: [] })).status).toBe(400);
  });

  it("revient au modèle de ses rôles", async () => {
    expect((await DELETE()).status).toBe(200);
    expect(prismaMock.homeLayoutSetting.deleteMany).toHaveBeenCalledWith({ where: { churchId: "church-1", userId } });
  });
});
