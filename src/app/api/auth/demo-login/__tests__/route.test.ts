import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { POST } = await import("../route");

function postForm(profile?: string, cookie?: string) {
  const formData = new FormData();
  if (profile !== undefined) formData.set("profile", profile);
  return POST(
    new Request("https://demo.example.org/api/auth/demo-login", {
      method: "POST",
      body: formData,
      headers: cookie ? { cookie } : {},
    })
  );
}

describe("POST /api/auth/demo-login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("KOINONIA_DEMO", "true");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("répond 404 hors de l'instance de démo", async () => {
    vi.stubEnv("KOINONIA_DEMO", "");
    const res = await postForm("sarah");
    expect(res.status).toBe(404);
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("renvoie à l'écran de connexion pour un profil inconnu, sans rien lire", async () => {
    const res = await postForm("super-admin");
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(prismaMock.user.findUnique).not.toHaveBeenCalled();
  });

  it("n'ouvre jamais un compte hors du domaine demo.invalid, même si la base le renvoie", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "vrai@gmail.com", isSuperAdmin: false });
    const res = await postForm("sarah");
    expect(res.status).toBe(302);
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("n'ouvre jamais un Super Admin", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "sarah@demo.invalid", isSuperAdmin: true });
    await postForm("sarah");
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("renvoie à l'écran de connexion si le seed de démo n'a pas été joué", async () => {
    prismaMock.user.findUnique.mockResolvedValue(null);
    await postForm("sarah");
    expect(prismaMock.session.create).not.toHaveBeenCalled();
  });

  it("ouvre une session de 12 h et remplace celle de l'appareil", async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: "u1", email: "sarah@demo.invalid", isSuperAdmin: false });
    prismaMock.session.create.mockResolvedValue({});
    prismaMock.session.deleteMany.mockResolvedValue({ count: 1 });

    const res = await postForm("sarah", "__Secure-authjs.session-token=ancien");

    expect(res.status).toBe(302);
    expect(prismaMock.session.deleteMany).toHaveBeenCalledWith({ where: { sessionToken: "ancien" } });
    const data = prismaMock.session.create.mock.calls[0][0].data;
    expect(data.userId).toBe("u1");
    const hours = (data.expires.getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(11.9);
    expect(hours).toBeLessThanOrEqual(12);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain("__Secure-authjs.session-token=");
    expect(setCookie.toLowerCase()).toContain("secure");
  });
});
