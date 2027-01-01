import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

const switchToDemoProfile = vi.fn();
const returnToOperator = vi.fn();
vi.mock("@/lib/demo-session", () => ({
  switchToDemoProfile: (...a: unknown[]) => switchToDemoProfile(...a),
  returnToOperator: (...a: unknown[]) => returnToOperator(...a),
}));

const { POST } = await import("../route");

function post(fields: Record<string, string>) {
  const formData = new FormData();
  for (const [k, v] of Object.entries(fields)) formData.set(k, v);
  return POST(new Request("https://demo.example.org/api/auth/demo-login", { method: "POST", body: formData }));
}

describe("POST /api/auth/demo-login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("KOINONIA_DEMO", "true");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("répond 404 hors de l'instance de démo", async () => {
    vi.stubEnv("KOINONIA_DEMO", "");
    const res = await post({ profile: "sarah" });
    expect(res.status).toBe(404);
    expect(switchToDemoProfile).not.toHaveBeenCalled();
  });

  it("refuse un profil inconnu sans rien tenter", async () => {
    const res = await post({ profile: "super-admin" });
    expect(res.status).toBe(403);
    expect(switchToDemoProfile).not.toHaveBeenCalled();
  });

  it("ouvre un profil de démo connu et renvoie vers /", async () => {
    switchToDemoProfile.mockResolvedValue(true);
    const res = await post({ profile: "sarah" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe("/");
    expect(switchToDemoProfile.mock.calls[0][2]).toBe("sarah@demo.invalid");
    expect(switchToDemoProfile.mock.calls[0][3]).toBe(12 * 60 * 60 * 1000);
  });

  it("répond 403 quand l'appareil n'a pas l'accès démo", async () => {
    switchToDemoProfile.mockResolvedValue(false);
    const res = await post({ profile: "sarah" });
    expect(res.status).toBe(403);
  });

  it("revient au compte mis de côté, ou 403", async () => {
    returnToOperator.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await post({ action: "return" })).status).toBe(302);
    expect((await post({ action: "return" })).status).toBe(403);
    expect(switchToDemoProfile).not.toHaveBeenCalled();
  });
});
