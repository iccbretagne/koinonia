import { describe, it, expect, vi, beforeEach } from "vitest";
import { NextResponse } from "next/server";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const { sessionCookieFor, replaceSession } = await import("../session-login");

const req = (url: string, headers: Record<string, string> = {}) => new Request(url, { headers });

describe("ouverture de session sans Google (ADR-0037)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("garde le nom de cookie qu'Auth.js a déjà posé, sinon choisit selon le protocole", () => {
    expect(sessionCookieFor(req("http://x/", { cookie: "a=1; __Secure-authjs.session-token=tok" }))).toEqual({ name: "__Secure-authjs.session-token", secure: true, current: "tok" });
    expect(sessionCookieFor(req("http://x/", { cookie: "authjs.session-token=tok2" }))).toEqual({ name: "authjs.session-token", secure: false, current: "tok2" });
    expect(sessionCookieFor(req("http://x/", { "x-forwarded-proto": "https" })).name).toBe("__Secure-authjs.session-token");
    expect(sessionCookieFor(req("http://x/")).name).toBe("authjs.session-token");
  });

  it("supprime la session en cours puis en crée une pour le vendeur", async () => {
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });
    prismaMock.session.create.mockResolvedValue({});
    const res = NextResponse.json({});
    await replaceSession(req("https://x/", { cookie: "__Secure-authjs.session-token=old" }), res, "u2", 3_600_000);
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: "old" } });
    const data = prismaMock.session.create.mock.calls[0][0].data;
    expect(data.userId).toBe("u2");
    expect(data.scope).toBe("TILL");
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toContain(`__Secure-authjs.session-token=${data.sessionToken}`);
    expect(cookie).toMatch(/Secure/);
    expect(cookie).toMatch(/HttpOnly/i);
  });
});

describe("lecture d'un cookie sans expression régulière", async () => {
  const { cookieValue } = await import("../cookies");
  it("nom exact seulement, valeur décodée, en-tête absent ou abîmé sans erreur", () => {
    expect(cookieValue("a=1; koinonia-till=p1.cle; b=2", "koinonia-till")).toBe("p1.cle");
    expect(cookieValue("xkoinonia-till=pirate; koinonia-till=bon", "koinonia-till")).toBe("bon");
    expect(cookieValue("x=%E2%9C%93", "x")).toBe("✓");
    expect(cookieValue("x=%E2%9C", "x")).toBeNull();
    expect(cookieValue(null, "x")).toBeNull();
    expect(cookieValue("a.b=1", "a\\.b")).toBeNull();
  });
});
