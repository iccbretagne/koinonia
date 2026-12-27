import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAuthScopeMocks, createSession, fakeHasChurchPermission } from "@/__mocks__/auth";

const requireChurchPermission = vi.fn();
const admitToChurch = vi.fn();
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
vi.mock("@/lib/notifications", () => ({ createNotification: vi.fn() }));
vi.mock("@/lib/onboarding", () => ({ findDuplicateCandidates: vi.fn().mockResolvedValue([]) }));
vi.mock("@/lib/admission", () => ({ admitToChurch }));
vi.mock("@/lib/auth", () => ({
  requireChurchPermission,
  resolveChurchId: vi.fn().mockResolvedValue("church-1"),
  hasChurchPermission: fakeHasChurchPermission,
  ...createAuthScopeMocks(),
}));

const { PATCH } = await import("../route");
const approve = () =>
  PATCH(new Request("http://localhost", { method: "PATCH", body: JSON.stringify({ action: "approve" }) }), { params: Promise.resolve({ id: "req-1" }) });
const caller = (role: "ADMIN" | "SECRETARY" | "MINISTER") =>
  createSession({
    id: "caller",
    churchRoles: [
      { id: "r", churchId: "church-1", role, ministryId: role === "MINISTER" ? "min-1" : null, church: { id: "church-1", name: "ICC", slug: "icc" }, departments: [] },
    ],
  });
const request = (over: object = {}) =>
  prismaMock.memberLinkRequest.findUnique.mockResolvedValue({
    id: "req-1", churchId: "church-1", userId: "someone", status: "PENDING", memberId: null, member: null,
    firstName: "Anne", lastName: "D", phone: null, departmentId: "dept-1", ministryId: "min-1", requestedRole: null,
    user: { id: "someone", email: "a@example.com" }, ...over,
  });

describe("approbation d'une demande : périmètre et auto-approbation", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.department.findMany.mockResolvedValue([{ id: "dept-1" }]);
    prismaMock.department.count.mockResolvedValue(0);
    prismaMock.memberLinkRequest.update.mockResolvedValue({});
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof prismaMock) => unknown) => fn(prismaMock));
    admitToChurch.mockResolvedValue({ memberId: "m-new" });
  });

  it("un Ministre approuve une demande entièrement dans son ministère", async () => {
    requireChurchPermission.mockResolvedValue(caller("MINISTER"));
    request({ requestedRole: "DEPUTY" });
    expect((await approve()).status).toBe(200);
  });

  it.each([
    ["département d'un autre ministère", { departmentId: "dept-hors" }],
    ["ministère d'un autre", { ministryId: "min-hors" }],
    ["fiche d'un autre ministère", { memberId: "m9", member: { departments: [{ departmentId: "dept-hors" }] } }],
    ["rôle qu'il ne peut pas attribuer", { requestedRole: "REPORTER" }],
    ["sa propre demande", { userId: "caller" }],
  ])("un Ministre est refusé : %s", async (_label, over) => {
    requireChurchPermission.mockResolvedValue(caller("MINISTER"));
    request(over);
    expect((await approve()).status).toBe(403);
    expect(admitToChurch).not.toHaveBeenCalled();
  });

  it("la Secrétaire n'approuve pas sa propre demande ; l'Admin le peut", async () => {
    request({ userId: "caller", requestedRole: "MINISTER" });
    requireChurchPermission.mockResolvedValue(caller("SECRETARY"));
    expect((await approve()).status).toBe(403);
    requireChurchPermission.mockResolvedValue(caller("ADMIN"));
    expect((await approve()).status).toBe(200);
  });
});
