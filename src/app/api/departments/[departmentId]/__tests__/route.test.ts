import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

const mockRequireChurchPermission = vi.fn();
const mockResolveChurchId = vi.fn().mockResolvedValue("church-1");
const mockHasChurchPermission = vi.fn();
vi.mock("@/lib/auth", () => ({
  hasChurchPermission: (...args: unknown[]) => mockHasChurchPermission(...args),
  requireChurchPermission: (...args: unknown[]) => mockRequireChurchPermission(...args),
  resolveChurchId: (...args: unknown[]) => mockResolveChurchId(...args),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { PATCH } = await import("../route");
const makeParams = (departmentId: string) => Promise.resolve({ departmentId });

function makeRequest(body: unknown) {
  return new Request("http://localhost", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("PATCH /api/departments/[departmentId] — assignation de fonction (spec 046)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockResolveChurchId.mockResolvedValue("church-1");
    mockRequireChurchPermission.mockResolvedValue({
      user: { id: "admin-1", isSuperAdmin: false },
    });
    mockHasChurchPermission.mockResolvedValue(true);
    prismaMock.department.findUnique.mockResolvedValue({
      id: "dept-B",
      isSystem: false,
      ministry: { churchId: "church-1" },
    } as never);
    prismaMock.department.update.mockResolvedValue({
      id: "dept-B",
      name: "Intégration Jeunes",
      function: "INTEGRATION",
    } as never);
  });

  it("assigne une fonction à un second département sans désassigner le premier", async () => {
    const res = await PATCH(makeRequest({ function: "INTEGRATION" }), { params: makeParams("dept-B") });

    expect(res.status).toBe(200);
    expect(prismaMock.department.update).toHaveBeenCalledWith({
      where: { id: "dept-B" },
      data: { function: "INTEGRATION" },
      select: { id: true, name: true, function: true },
    });
    // Aucune écriture sur un autre département — le premier reste porteur de la fonction.
    expect(prismaMock.department.updateMany).not.toHaveBeenCalled();
  });

  it("retirer la fonction d'un département n'affecte aucun autre département", async () => {
    prismaMock.department.update.mockResolvedValue({
      id: "dept-B",
      name: "Intégration Jeunes",
      function: null,
    } as never);

    const res = await PATCH(makeRequest({ function: null }), { params: makeParams("dept-B") });

    expect(res.status).toBe(200);
    expect(prismaMock.department.updateMany).not.toHaveBeenCalled();
  });

  it.each(["SECRETARIAT", "INTEGRATION", "MSDP", "VIE_DES_STAR", "FORMATION", "NAVETTE", "LIBRAIRIE"])(
    "sans access:admins, %s ne se donne pas",
    async (fn) => {
      mockHasChurchPermission.mockResolvedValue(false);
      const res = await PATCH(makeRequest({ function: fn }), { params: makeParams("dept-B") });
      expect(res.status).toBe(403);
      expect(prismaMock.department.update).not.toHaveBeenCalled();
    }
  );

  it("sans access:admins, une fonction sensible ne se retire pas non plus", async () => {
    mockHasChurchPermission.mockResolvedValue(false);
    prismaMock.department.findUnique.mockResolvedValue({ id: "dept-B", isSystem: false, function: "MSDP" } as never);
    const res = await PATCH(makeRequest({ function: null }), { params: makeParams("dept-B") });
    expect(res.status).toBe(403);
  });

  it("sans access:admins, une fonction ordinaire reste réglable", async () => {
    mockHasChurchPermission.mockResolvedValue(false);
    const res = await PATCH(makeRequest({ function: "PHOTOS" }), { params: makeParams("dept-B") });
    expect(res.status).toBe(200);
  });

  it("refuse une fonction inconnue", async () => {
    const res = await PATCH(makeRequest({ function: "AUTRE" }), { params: makeParams("dept-B") });
    expect(res.status).toBe(400);
  });
});
