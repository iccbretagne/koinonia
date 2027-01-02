import { beforeEach, describe, expect, it, vi } from "vitest";
import { createSession, fakeHasChurchPermission } from "@/__mocks__/auth";

/** Routes du pilotage financier (spec 106) : qui peut confier, accepter, changer et mettre fin. */
let session = createSession();
const as = (churchId: string, role = "ADMIN", isSuperAdmin = false) =>
  createSession({ id: "u", isSuperAdmin, churchRoles: [{ id: "r", churchId, role: role as never, ministryId: null, church: { id: churchId, name: churchId, slug: churchId }, departments: [] }] });
let current = "rennes";
vi.mock("@/lib/auth", () => ({
  requireAuth: async () => session,
  getCurrentChurchId: async () => current,
  hasChurchPermission: (...a: Parameters<typeof fakeHasChurchPermission>) => fakeHasChurchPermission(...a),
  requireChurchPermission: async (p: string, c: string) => {
    if (!(await fakeHasChurchPermission(session, p, c))) throw new Error("FORBIDDEN");
    return session;
  },
  requireSuperAdmin: async () => {
    if (!session.user.isSuperAdmin) throw new Error("FORBIDDEN");
    return session;
  },
}));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_SENSITIVE: {} }));
const store = { set: vi.fn(), delete: vi.fn(), get: vi.fn() };
vi.mock("next/headers", () => ({ cookies: async () => store, headers: async () => new Headers() }));
const service = {
  createDelegationCode: vi.fn(async () => ({ id: "d", code: "AAAA-BBBB-CCCC", expiresAt: "x" })),
  acceptDelegation: vi.fn(async () => ({ id: "d" })),
  createDirectDelegation: vi.fn(async () => ({ id: "d" })),
  loadLiveDelegation: vi.fn(async () => ({ id: "d", status: "ACTIVE", ownerChurchId: "vannes", delegateChurchId: "rennes" })),
  updateDelegation: vi.fn(),
  revokeDelegation: vi.fn(),
  listSteeredChurches: vi.fn(async () => [{ churchId: "vannes", delegateChurchId: "rennes", capabilities: new Set(["treasury.read"]) }]),
  getChurchDelegations: vi.fn(),
};
vi.mock("@/modules/finance-delegation", () => service);
vi.mock("@/lib/registry", () => ({ registry: { has: () => true } }));

const root = await import("../route");
const accept = await import("../accept/route");
const direct = await import("../direct/route");
const context = await import("../context/route");
const one = await import("../[id]/route");

const req = (body: unknown, method = "POST") => new Request("http://x/api/finance-delegations", { method, body: JSON.stringify(body), headers: { "content-type": "application/json" } });
const params = { params: Promise.resolve({ id: "d" }) };
const code = "ABCD-EFGH-JKMN";

beforeEach(() => {
  vi.clearAllMocks();
  current = "rennes";
});

describe("routes du pilotage financier", () => {
  it("confier : l'Admin de l'église seulement, ni son Comptable ni l'Admin d'une autre", async () => {
    const body = { churchId: "vannes", capabilities: ["accounting.read"] };
    session = as("vannes");
    expect((await root.POST(req(body))).status).toBe(201);
    for (const other of [as("vannes", "ACCOUNTANT"), as("vannes", "SECRETARY"), as("rennes")]) {
      session = other;
      expect((await root.POST(req(body))).status).toBe(403);
    }
    expect(service.createDelegationCode).toHaveBeenCalledTimes(1);
  });
  it("accepter : au nom de sa propre église", async () => {
    const body = { churchId: "rennes", code, allAccountants: true, memberIds: [] };
    session = as("rennes", "ACCOUNTANT");
    expect((await accept.POST(req(body))).status).toBe(403);
    session = as("rennes");
    expect((await accept.POST(req(body))).status).toBe(201);
    expect(service.acceptDelegation).toHaveBeenCalledWith("ABCDEFGHJKMN", "rennes", { allAccountants: true, memberIds: [] }, "u");
  });
  it("mise en place directe : Super Admin seulement", async () => {
    const body = { ownerChurchId: "vannes", delegateChurchId: "rennes", capabilities: ["accounting.read"], allAccountants: true, memberIds: [] };
    session = as("vannes");
    expect((await direct.POST(req(body))).status).toBe(403);
    session = as("rennes", "ADMIN", true);
    expect((await direct.POST(req(body))).status).toBe(201);
  });
  it("droits à l'église qui confie, personnes à celle qui pilote, fin aux deux ; autre église : 404", async () => {
    const rights = { capabilities: ["accounting.read"] };
    const people = { people: { allAccountants: true, memberIds: [] } };
    session = as("rennes");
    expect((await one.PATCH(req(rights, "PATCH"), params)).status).toBe(403);
    expect((await one.PATCH(req(people, "PATCH"), params)).status).toBe(200);
    expect((await one.DELETE(req({}, "POST"), params)).status).toBe(200);
    session = as("vannes");
    expect((await one.PATCH(req(rights, "PATCH"), params)).status).toBe(200);
    expect((await one.PATCH(req(people, "PATCH"), params)).status).toBe(403);
    expect((await one.DELETE(req({}, "POST"), params)).status).toBe(200);
    session = as("brest");
    expect((await one.PATCH(req(rights, "PATCH"), params)).status).toBe(404);
    expect((await one.DELETE(req({}, "POST"), params)).status).toBe(404);
  });
  it("comptes affichés : seulement une église réellement pilotée", async () => {
    session = as("rennes", "ACCOUNTANT");
    expect((await context.PUT(req({ churchId: "brest" }, "PUT"))).status).toBe(403);
    expect(store.set).not.toHaveBeenCalled();
    expect((await context.PUT(req({ churchId: "vannes" }, "PUT"))).status).toBe(200);
    expect(store.set).toHaveBeenCalledWith("koinonia-finance-church", "vannes", expect.objectContaining({ httpOnly: true, sameSite: "lax" }));
    expect((await context.PUT(req({ churchId: null }, "PUT"))).status).toBe(200);
    expect(store.delete).toHaveBeenCalled();
  });
});
