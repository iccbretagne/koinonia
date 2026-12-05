import { describe, it, expect, vi, beforeEach } from "vitest";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop }));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: {} }));
const svc = {
  assertBookshopWritable: vi.fn(), pendingBaskets: vi.fn(), sendBasket: vi.fn(), basketChurchId: vi.fn(), takeBasket: vi.fn() };
vi.mock("@/modules/bookshop", () => svc);

const list = await import("../baskets/route");
const take = await import("../baskets/[id]/take/route");
const team = { session: { user: { id: "u1" } }, churchId: "c1", access: { sell: true } };
const req = (b: unknown) => new Request("http://x/api", { method: "POST", body: JSON.stringify(b), headers: { "Content-Type": "application/json" } });

describe("routes des paniers du téléphone (spec 097, lot 6)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    requireCurrentBookshop.mockResolvedValue(team);
    requireBookshop.mockResolvedValue(team);
  });

  it("envoi et liste : capacité sell dans l'église courante", async () => {
    svc.sendBasket.mockResolvedValue({ id: "k1" });
    expect((await list.POST(req({ lines: [{ bookId: "b1", quantity: 1 }] }))).status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith("sell");
    expect(svc.sendBasket).toHaveBeenCalledWith("c1", { lines: [{ bookId: "b1", quantity: 1 }], buyerGender: null, buyerAge: null, buyerStar: null }, "u1");
    expect((await list.POST(req({ lines: [] }))).status).toBe(400);
    svc.pendingBaskets.mockResolvedValue([]);
    expect((await list.GET()).status).toBe(200);
  });

  it("prise : l'église qui fait foi est celle du panier ; inconnu ⇒ 404", async () => {
    svc.basketChurchId.mockResolvedValue("c1");
    svc.takeBasket.mockResolvedValue({ lines: [] });
    expect((await take.POST(new Request("http://x"), { params: Promise.resolve({ id: "k1" }) })).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("sell", "c1");
    expect(svc.takeBasket).toHaveBeenCalledWith("c1", "k1", "u1");
    svc.basketChurchId.mockResolvedValue(null);
    expect((await take.POST(new Request("http://x"), { params: Promise.resolve({ id: "zz" }) })).status).toBe(404);
  });
});
