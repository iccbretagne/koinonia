import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Adapter } from "next-auth/adapters";

const rawAuth = vi.fn();
const pathname = { value: null as string | null };
vi.mock("next-auth", () => ({ default: () => ({ auth: rawAuth, handlers: {}, signIn: vi.fn(), signOut: vi.fn() }) }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("next/headers", () => ({ headers: async () => new Headers(pathname.value ? { "x-koinonia-pathname": pathname.value } : {}) }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));

const { keepTillExpiry, tillVerdict } = await import("../till-session");
const { auth, requireAuth } = await import("../auth");

describe("session de caisse (ADR-0037)", () => {
  beforeEach(() => vi.clearAllMocks());

  it.each([
    ["/ressources/librairie", "allow"],
    ["/ressources/librairie/caisse", "allow"],
    ["/api/bookshop/sales", "allow"],
    ["/librairie/icc-rennes", "allow"],
    ["/caisse", "allow"],
    ["/ressources/librairie-autre", "redirect"],
    ["/", "redirect"],
    ["/pastoral/suivi", "redirect"],
    ["/api/members", "deny"],
    ["/api/bookshopping", "deny"],
    [null, "deny"],
  ])("%s : %s", (path, verdict) => expect(tillVerdict(path)).toBe(verdict));

  it("auth() ne rend la session de caisse que dans la librairie", async () => {
    const till = { user: { id: "u1" }, till: true };
    rawAuth.mockResolvedValue(till);
    pathname.value = "/api/bookshop/sales";
    expect(await auth()).toBe(till);
    pathname.value = "/api/care/requests";
    expect(await auth()).toBeNull();
    await expect(requireAuth()).rejects.toThrow("UNAUTHORIZED");
    pathname.value = null;
    expect(await auth()).toBeNull();
    pathname.value = "/personnes/integration";
    await expect(auth()).rejects.toThrow("REDIRECT /ressources/librairie/caisse");
  });

  it("une session ordinaire n'est pas limitée", async () => {
    const plain = { user: { id: "u1" }, till: false };
    rawAuth.mockResolvedValue(plain);
    pathname.value = "/api/care/requests";
    expect(await auth()).toBe(plain);
  });

  it("l'échéance d'une session de caisse n'est jamais prolongée", async () => {
    const updateSession = vi.fn().mockResolvedValue({ prolonged: true });
    const stored = { sessionToken: "t", userId: "u1", expires: new Date("2026-12-27T20:00:00Z"), scope: "TILL" as string | null };
    const adapter = keepTillExpiry({ updateSession } as unknown as Adapter, async () => stored);
    expect(await adapter.updateSession!({ sessionToken: "t", expires: new Date("2027-01-26T20:00:00Z") })).toBe(stored);
    expect(updateSession).not.toHaveBeenCalled();
    stored.scope = null;
    await adapter.updateSession!({ sessionToken: "t", expires: new Date("2027-01-26T20:00:00Z") });
    expect(updateSession).toHaveBeenCalledOnce();
  });
});
