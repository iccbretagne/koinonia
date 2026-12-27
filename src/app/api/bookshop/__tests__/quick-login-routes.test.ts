import { describe, it, expect, vi, beforeEach } from "vitest";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
const getBookshopAccess = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop, getBookshopAccess }));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: {} }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
const buildSessionForUser = vi.fn();
vi.mock("@/lib/auth", () => ({ buildSessionForUser }));
const replaceSession = vi.fn();
vi.mock("@/lib/session-login", () => ({ replaceSession, sessionCookieFor: () => ({ secure: true }) }));
const svc = {
  assertBookshopWritable: vi.fn(),
  createQuickLogin: vi.fn(),
  quickLoginStatus: vi.fn(),
  quickLoginByToken: vi.fn(),
  approveQuickLogin: vi.fn(),
  consumeQuickLogin: vi.fn(),
  QUICK_LOGIN_TTL_MS: 120_000,
  QUICK_LOGIN_SESSION_MS: 43_200_000,
};
vi.mock("@/modules/bookshop", () => svc);

const root = await import("../quick-login/route");
const approve = await import("../quick-login/approve/route");
const complete = await import("../quick-login/complete/route");
const team = { session: { user: { id: "u1" } }, churchId: "c1", access: { sell: true } };
const post = (body?: unknown, cookie?: string) =>
  new Request("https://koinonia.test/api/bookshop/quick-login", {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
    headers: { "Content-Type": "application/json", ...(cookie ? { cookie } : {}) },
  });
const TOKEN = "t".repeat(43);

describe("routes de la connexion rapide à la caisse (spec 097, lot 8f)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireCurrentBookshop.mockResolvedValue(team);
    requireBookshop.mockResolvedValue(team);
  });

  it("création : capacité sell dans l'église courante, adresse du QR et cookie réservé, secret", async () => {
    svc.createQuickLogin.mockResolvedValue({ id: "q1", token: TOKEN, deviceSecret: "s3cr3t", expiresAt: new Date("2026-12-06T10:02:00Z") });
    const res = await root.POST(post());
    expect(res.status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith("sell");
    expect(svc.createQuickLogin).toHaveBeenCalledWith("c1", { userId: "u1" });
    const body = await res.json();
    expect(body.path).toBe(`/ressources/librairie/connexion/${TOKEN}`);
    expect(JSON.stringify(body)).not.toContain("s3cr3t");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain("koinonia-quick-login=q1.s3cr3t");
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toContain("Path=/api/bookshop");
  });

  it("état : sans cookie, expiré ; avec, lu avec le secret", async () => {
    expect(await (await root.GET(post())).json()).toEqual({ status: "expired" });
    svc.quickLoginStatus.mockResolvedValue("approved");
    expect(await (await root.GET(post(undefined, "koinonia-quick-login=q1.s3cr3t"))).json()).toEqual({ status: "approved" });
    expect(svc.quickLoginStatus).toHaveBeenCalledWith("q1", "s3cr3t");
  });

  it("confirmation : l'église qui fait foi est celle du code ; inconnu ⇒ 404", async () => {
    svc.quickLoginByToken.mockResolvedValue({ id: "q1", churchId: "c2", usable: true });
    expect((await approve.POST(post({ token: TOKEN }))).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("sell", "c2");
    expect(svc.approveQuickLogin).toHaveBeenCalledWith(TOKEN, "u1");
    svc.quickLoginByToken.mockResolvedValue(null);
    expect((await approve.POST(post({ token: TOKEN }))).status).toBe(404);
    expect((await approve.POST(post({ token: "court" }))).status).toBe(400);
  });

  it("confirmation : jamais depuis une session de caisse", async () => {
    svc.quickLoginByToken.mockResolvedValue({ id: "q1", churchId: "c1", usable: true });
    requireBookshop.mockResolvedValue({ ...team, session: { ...team.session, till: true } });
    expect((await approve.POST(post({ token: TOKEN }))).status).toBe(403);
    expect(svc.approveQuickLogin).not.toHaveBeenCalled();
  });

  it("ouverture : consomme avec le secret, revérifie le droit du vendeur, remplace la session", async () => {
    svc.consumeQuickLogin.mockResolvedValue({ userId: "u2", churchId: "c1", previousUserId: "u1", tillId: null });
    buildSessionForUser.mockResolvedValue({ user: { id: "u2" } });
    getBookshopAccess.mockResolvedValue({ sell: true });
    const res = await complete.POST(post(undefined, "koinonia-quick-login=q1.s3cr3t"));
    expect(res.status).toBe(200);
    expect(svc.consumeQuickLogin).toHaveBeenCalledWith("q1", "s3cr3t");
    expect(replaceSession).toHaveBeenCalledWith(expect.any(Request), expect.anything(), "u2", 43_200_000);
    expect(await res.json()).toEqual({ redirect: "/ressources/librairie/caisse" });

    // Le vendeur a perdu son accès entre-temps : aucune session ouverte.
    replaceSession.mockClear();
    getBookshopAccess.mockResolvedValue({ sell: false });
    expect((await complete.POST(post(undefined, "koinonia-quick-login=q1.s3cr3t"))).status).toBe(409);
    expect(replaceSession).not.toHaveBeenCalled();

    // Code d'une autre église que celle de la caisse : refusé.
    getBookshopAccess.mockResolvedValue({ sell: true });
    svc.consumeQuickLogin.mockResolvedValue({ userId: "u2", churchId: "autre", previousUserId: "u1", tillId: null });
    expect((await complete.POST(post(undefined, "koinonia-quick-login=q1.s3cr3t"))).status).toBe(409);

    // Sans cookie : rien n'est consommé.
    svc.consumeQuickLogin.mockClear();
    expect((await complete.POST(post())).status).toBe(409);
    expect(svc.consumeQuickLogin).not.toHaveBeenCalled();
  });
});
