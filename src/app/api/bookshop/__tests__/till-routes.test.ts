import { describe, it, expect, vi, beforeEach } from "vitest";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
const getBookshopAccess = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop, getBookshopAccess }));
const requireRateLimit = vi.fn();
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit, getClientIp: () => "1.2.3.4", RATE_LIMIT_MUTATION: {} }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
const buildSessionForUser = vi.fn();
vi.mock("@/lib/auth", () => ({ buildSessionForUser }));
const replaceSession = vi.fn();
vi.mock("@/lib/session-login", () => ({ replaceSession, sessionCookieFor: () => ({ secure: true }) }));
const svc = {
  assertBookshopWritable: vi.fn(),
  createQuickLogin: vi.fn(),
  quickLoginStatus: vi.fn(),
  consumeQuickLogin: vi.fn(),
  tillByKey: vi.fn(),
  touchTill: vi.fn(),
  registerTill: vi.fn(),
  listTills: vi.fn(),
  revokeTill: vi.fn(),
  tillChurchId: vi.fn(),
  QUICK_LOGIN_TTL_MS: 120_000,
  QUICK_LOGIN_SESSION_MS: 43_200_000,
};
vi.mock("@/modules/bookshop", () => svc);

const start = await import("../public/till-login/route");
const complete = await import("../public/till-login/complete/route");
const tills = await import("../tills/route");
const till = await import("../tills/[id]/route");
const lead = { session: { user: { id: "u1" } }, churchId: "c1", access: { manage: true } };
const req = (method: string, cookie?: string, body?: unknown) =>
  new Request("https://koinonia.test/x", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) } });
const TILL = "koinonia-till=p1.cle";

describe("poste de caisse enregistré et lien de démarrage (spec 097, lot 8f)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireCurrentBookshop.mockResolvedValue(lead);
    requireBookshop.mockResolvedValue(lead);
    svc.tillByKey.mockResolvedValue({ id: "p1", churchId: "c1", name: "Hall" });
  });

  it("sans poste enregistré : 404, aucun code créé ; débit limité par adresse", async () => {
    expect((await start.POST(req("POST"))).status).toBe(404);
    svc.tillByKey.mockResolvedValue(null);
    expect((await start.POST(req("POST", TILL))).status).toBe(404);
    expect(svc.createQuickLogin).not.toHaveBeenCalled();
    expect(requireRateLimit.mock.calls[0][1].prefix).toBe("bookshop-till:1.2.3.4");
  });

  it("poste enregistré : un code au nom du poste, dans son église", async () => {
    svc.createQuickLogin.mockResolvedValue({ id: "q1", token: "t".repeat(43), deviceSecret: "s", expiresAt: new Date("2026-12-06T10:02:00Z") });
    const res = await start.POST(req("POST", TILL));
    expect(res.status).toBe(201);
    expect(svc.tillByKey).toHaveBeenCalledWith("p1", "cle");
    expect(svc.createQuickLogin).toHaveBeenCalledWith("c1", { tillId: "p1" });
    expect((await res.json()).till).toBe("Hall");
  });

  it("ouverture : le code doit venir de ce poste ; la session est ouverte au nom du vendeur", async () => {
    buildSessionForUser.mockResolvedValue({ user: { id: "u2" } });
    getBookshopAccess.mockResolvedValue({ sell: true });
    svc.consumeQuickLogin.mockResolvedValue({ userId: "u2", churchId: "c1", previousUserId: null, tillId: "p1" });
    const res = await complete.POST(req("POST", `${TILL}; koinonia-quick-login=q1.s`));
    expect(res.status).toBe(200);
    expect(replaceSession).toHaveBeenCalledWith(expect.any(Request), expect.anything(), "u2", 43_200_000);
    expect(svc.touchTill).toHaveBeenCalledWith("p1");

    replaceSession.mockClear();
    svc.consumeQuickLogin.mockResolvedValue({ userId: "u2", churchId: "c1", previousUserId: "u9", tillId: null });
    expect((await complete.POST(req("POST", `${TILL}; koinonia-quick-login=q1.s`))).status).toBe(409);
    expect(replaceSession).not.toHaveBeenCalled();
  });

  it("enregistrer et retirer un poste : capacité manage, cookie posé puis effacé", async () => {
    svc.registerTill.mockResolvedValue({ id: "p9", key: "k9" });
    const res = await tills.POST(req("POST", undefined, { name: "Caisse du hall" }));
    expect(res.status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith("manage");
    expect(res.headers.get("set-cookie")).toContain("koinonia-till=p9.k9");
    expect((await tills.POST(req("POST", undefined, { name: "" }))).status).toBe(400);

    svc.tillChurchId.mockResolvedValue("c1");
    const del = await till.DELETE(req("DELETE", "koinonia-till=p9.k9"), { params: Promise.resolve({ id: "p9" }) });
    expect(del.status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("manage", "c1");
    expect(del.headers.get("set-cookie")).toContain("koinonia-till=;");
    svc.tillChurchId.mockResolvedValue(null);
    expect((await till.DELETE(req("DELETE"), { params: Promise.resolve({ id: "zz" }) })).status).toBe(404);
  });
});
