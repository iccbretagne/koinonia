import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiError } from "@/lib/api-utils";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop }));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: {} }));
const svc = {
  adjustmentChurchId: vi.fn(),
  reviewAdjustment: vi.fn(),
  declareAdjustment: vi.fn(),
  createReceipt: vi.fn(),
  bookChurchId: vi.fn(),
  getBook: vi.fn(),
};
vi.mock("@/modules/bookshop", () => svc);

const adjReview = await import("../adjustments/[id]/route");
const adjustments = await import("../adjustments/route");
const book = await import("../books/[id]/route");

const ok = (manage: boolean) => ({ session: { user: { id: "u1" } }, churchId: "church-obj", access: { view: true, sell: true, manage } });
const req = (body?: unknown, method = "POST") => new Request("http://x/api/bookshop", { method, body: body === undefined ? undefined : JSON.stringify(body), headers: { "Content-Type": "application/json" } });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

describe("routes de la librairie (spec 097, lot 1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("relecture : l'église qui fait foi est celle de l'ajustement ; inconnu ⇒ 404", async () => {
    svc.adjustmentChurchId.mockResolvedValue(null);
    expect((await adjReview.PATCH(req({ decision: "apply" }, "PATCH"), ctx("x"))).status).toBe(404);
    expect(requireBookshop).not.toHaveBeenCalled();

    svc.adjustmentChurchId.mockResolvedValue("church-obj");
    requireBookshop.mockResolvedValue(ok(true));
    svc.reviewAdjustment.mockResolvedValue({ id: "a1" });
    expect((await adjReview.PATCH(req({ decision: "apply" }, "PATCH"), ctx("a1"))).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("manage", "church-obj");
  });

  it("refus de la garde transmis tel quel (404 sans capacité, 403 insuffisante)", async () => {
    svc.adjustmentChurchId.mockResolvedValue("church-obj");
    requireBookshop.mockRejectedValue(new ApiError(403, "Droits insuffisants"));
    expect((await adjReview.PATCH(req({ decision: "apply" }, "PATCH"), ctx("a1"))).status).toBe(403);
    svc.bookChurchId.mockResolvedValue("church-obj");
    requireBookshop.mockRejectedValue(new ApiError(404, "Introuvable"));
    expect((await book.GET(req(undefined, "GET"), ctx("b1"))).status).toBe(404);
  });

  it("ajustement : équipe ou gestion, auteur et statut transmis au service", async () => {
    requireCurrentBookshop.mockResolvedValue(ok(false));
    svc.declareAdjustment.mockResolvedValue({ id: "a1", status: "PENDING" });
    const res = await adjustments.POST(req({ bookId: "b1", originId: "o1", delta: -1, reason: "DAMAGE" }));
    expect(res.status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith(["sell", "manage"]);
    expect(svc.declareAdjustment).toHaveBeenCalledWith("church-obj", expect.objectContaining({ delta: -1 }), { id: "u1", manage: false });
    expect((await adjustments.POST(req({ bookId: "b1", originId: "o1", delta: 0, reason: "DAMAGE" }))).status).toBe(400);
  });
});
