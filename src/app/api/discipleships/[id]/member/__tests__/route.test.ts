import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { ApiError } from "@/lib/api-utils";

const assertCanChangeMemberEmail = vi.fn();
const logAudit = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit }));
vi.mock("@/lib/member-scope", () => ({ assertCanChangeMemberEmail }));
vi.mock("@/lib/auth", () => ({
  requireChurchPermission: vi.fn().mockResolvedValue({ user: { id: "fd-1" } }),
  getDiscipleshipScope: vi.fn().mockResolvedValue({ scoped: true, memberId: "maker" }),
}));

const { PATCH } = await import("../route");
const disciple = { id: "m1", email: "avant@example.com" };
const patch = (email: string) =>
  PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ firstName: "Anne", lastName: "D", email }) }), {
    params: Promise.resolve({ id: "rel-1" }),
  });

describe("PATCH /api/discipleships/[id]/member", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.discipleship.findUnique.mockResolvedValue({ discipleId: "m1", discipleMakerId: "maker", churchId: "church-1", disciple });
    prismaMock.member.update.mockResolvedValue({ id: "m1" });
  });

  it("n'écrit rien quand l'email de la fiche ne peut pas être changé par l'appelant", async () => {
    assertCanChangeMemberEmail.mockRejectedValueOnce(new ApiError(403, "non"));
    expect((await patch("apres@example.com")).status).toBe(403);
    expect(prismaMock.member.update).not.toHaveBeenCalled();
  });

  it("vérifie l'email dans l'église de la relation, puis journalise sans coordonnée", async () => {
    expect((await patch("apres@example.com")).status).toBe(200);
    expect(assertCanChangeMemberEmail).toHaveBeenCalledWith(expect.anything(), "church-1", disciple, "apres@example.com");
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ entityId: "m1", details: { via: "discipleship", emailChanged: true } }));
    expect(JSON.stringify(logAudit.mock.calls)).not.toContain("@example.com");
  });
});
