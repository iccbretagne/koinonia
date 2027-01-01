import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { NextResponse } from "next/server";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { switchToDemoProfile, returnToOperator, demoSwitchState, DEMO_ORIGIN_COOKIE } = await import("@/lib/demo-session");

const FUTURE = new Date(Date.now() + 24 * 3_600_000);
const OPERATOR = "ismael@example.org";

function req(cookie = "") {
  return new Request("https://demo.example.org/api/auth/demo-login", { method: "POST", headers: cookie ? { cookie } : {} });
}

function sessionRow(token: string, email: string, extra: Record<string, unknown> = {}) {
  return { sessionToken: token, expires: FUTURE, scope: null, userId: `id-${token}`, user: { email }, ...extra };
}

describe("demo-session — « Voir en tant que… »", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("DEMO_OPERATOR_EMAILS", ` ${OPERATOR.toUpperCase()} , autre@example.org`);
    prismaMock.session.create.mockResolvedValue({});
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
  });
  afterEach(() => vi.unstubAllEnvs());

  it("refuse un appareil sans accès démo, même Super Admin", async () => {
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", "superadmin@example.org"));
    const ok = await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), NextResponse.json({}), "sarah@demo.invalid", 3_600_000);
    expect(ok).toBe(false);
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("refuse une session de caisse ou expirée", async () => {
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", OPERATOR, { scope: "TILL" }));
    expect(await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), NextResponse.json({}), "sarah@demo.invalid", 1)).toBe(false);
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", OPERATOR, { expires: new Date(Date.now() - 1) }));
    expect(await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), NextResponse.json({}), "sarah@demo.invalid", 1)).toBe(false);
  });

  it("n'ouvre jamais un compte hors démo ni un Super Admin", async () => {
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", OPERATOR));
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "vrai@gmail.com", isSuperAdmin: false });
    expect(await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), NextResponse.json({}), "vrai@gmail.com", 1)).toBe(false);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "sarah@demo.invalid", isSuperAdmin: true });
    expect(await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), NextResponse.json({}), "sarah@demo.invalid", 1)).toBe(false);
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("garde la session de la personne de côté et ouvre le profil", async () => {
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", OPERATOR));
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "sarah@demo.invalid", isSuperAdmin: false });
    const res = NextResponse.json({});
    expect(await switchToDemoProfile(req("__Secure-authjs.session-token=t1"), res, "sarah@demo.invalid", 3_600_000)).toBe(true);
    expect(prismaMock.session.deleteMany).not.toHaveBeenCalled();
    expect(prismaMock.session.create.mock.calls[0][0].data.userId).toBe("u1");
    expect(res.cookies.get(DEMO_ORIGIN_COOKIE)?.value).toBe("t1");
    expect(res.cookies.get("__Secure-authjs.session-token")?.value).not.toBe("t1");
  });

  it("passe d'un profil à l'autre en fermant le précédent", async () => {
    prismaMock.session.findUnique.mockImplementation((async ({ where }: { where: { sessionToken: string } }) =>
      where.sessionToken === "t1" ? sessionRow("t1", OPERATOR) : sessionRow("p1", "sarah@demo.invalid")) as never);
    prismaMock.user.findUnique.mockResolvedValue({ id: "u2", email: "esther@demo.invalid", isSuperAdmin: false });
    const ok = await switchToDemoProfile(
      req(`__Secure-authjs.session-token=p1; ${DEMO_ORIGIN_COOKIE}=t1`), NextResponse.json({}), "esther@demo.invalid", 3_600_000);
    expect(ok).toBe(true);
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: "p1" } });
  });

  it("revient au compte mis de côté", async () => {
    prismaMock.session.findUnique.mockImplementation((async ({ where }: { where: { sessionToken: string } }) =>
      where.sessionToken === "t1" ? sessionRow("t1", OPERATOR) : sessionRow("p1", "sarah@demo.invalid")) as never);
    const res = NextResponse.json({});
    expect(await returnToOperator(req(`__Secure-authjs.session-token=p1; ${DEMO_ORIGIN_COOKIE}=t1`), res)).toBe(true);
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: "p1" } });
    expect(res.cookies.get("__Secure-authjs.session-token")?.value).toBe("t1");
  });

  it("indique au menu l'accès démo et le profil joué", async () => {
    expect(await demoSwitchState({ email: OPERATOR, originToken: null })).toEqual({ canSwitch: true, impersonating: false });
    expect(await demoSwitchState({ email: "autre-personne@example.org", originToken: null })).toEqual({ canSwitch: false, impersonating: false });
    prismaMock.session.findUnique.mockResolvedValue(sessionRow("t1", OPERATOR));
    expect(await demoSwitchState({ email: "sarah@demo.invalid", originToken: "t1" })).toEqual({ canSwitch: true, impersonating: true });
    prismaMock.session.findUnique.mockResolvedValue(null);
    expect(await demoSwitchState({ email: "sarah@demo.invalid", originToken: "t1" })).toEqual({ canSwitch: false, impersonating: false });
  });
});
