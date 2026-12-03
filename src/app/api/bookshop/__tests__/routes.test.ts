import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiError } from "@/lib/api-utils";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop }));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: {} }));
const svc = {
  assertBookshopWritable: vi.fn(),
  adjustmentChurchId: vi.fn(),
  reviewAdjustment: vi.fn(),
  declareAdjustment: vi.fn(),
  createReceipt: vi.fn(),
  bookChurchId: vi.fn(),
  getBook: vi.fn(),
  saleChurchId: vi.fn(),
  sessionChurchId: vi.fn(),
  createSale: vi.fn(),
  refundSale: vi.fn(),
  validateSession: vi.fn(),
  settlementLink: vi.fn(),
  deleteSettlement: vi.fn(),
  createCashMovement: vi.fn(),
};
let treasuryActive = true;
vi.mock("@/lib/registry", () => ({ registry: { has: (m: string) => m !== "treasury" || treasuryActive } }));
const treasury = { assertTreasuryDateOpen: vi.fn(), getActiveTreasuryAccount: vi.fn() };
vi.mock("@/modules/treasury", () => treasury);
vi.mock("@/modules/bookshop", () => svc);

const adjReview = await import("../adjustments/[id]/route");
const adjustments = await import("../adjustments/route");
const book = await import("../books/[id]/route");
const sales = await import("../sales/route");
const refund = await import("../sales/[id]/refund/route");
const validate = await import("../sessions/[id]/validate/route");
const settlement = await import("../settlements/[id]/route");
const movements = await import("../cash-movements/route");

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

  it("vente : équipe ou gestion dans l'église courante, vendeur = compte connecté ; règlements validés", async () => {
    requireCurrentBookshop.mockResolvedValue(ok(false));
    svc.createSale.mockResolvedValue({ id: "s1" });
    const body = { idempotencyKey: "6f1c1f3e-8a4b-4c2d-9e3f-1a2b3c4d5e6f", lines: [{ bookId: "b1", quantity: 1 }], payments: [{ method: "CASH", amount: 10 }] };
    expect((await sales.POST(req(body))).status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith(["sell", "manage"]);
    expect(svc.createSale).toHaveBeenCalledWith("church-obj", expect.objectContaining({ idempotencyKey: body.idempotencyKey }), { id: "u1", manage: false });
    expect((await sales.POST(req({ ...body, payments: [] }))).status).toBe(400);
    expect((await sales.POST(req({ ...body, idempotencyKey: "pas-un-uuid" }))).status).toBe(400);
  });

  it("avoir et validation : église de l'objet ; validation réservée à la gestion", async () => {
    svc.saleChurchId.mockResolvedValue(null);
    expect((await refund.POST(req({ idempotencyKey: "6f1c1f3e-8a4b-4c2d-9e3f-1a2b3c4d5e6f", lines: [{ lineId: "l1", quantity: 1 }], method: "CASH" }), ctx("x"))).status).toBe(404);
    svc.sessionChurchId.mockResolvedValue("church-obj");
    requireBookshop.mockResolvedValue(ok(true));
    svc.validateSession.mockResolvedValue({ id: "cs1", status: "VALIDATED" });
    expect((await validate.POST(req(), ctx("cs1"))).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("manage", "church-obj");
  });

  it("remise sur un compte de l'église : compte actif et mois ouvert ; trésorerie désactivée ⇒ 400", async () => {
    treasuryActive = true;
    requireCurrentBookshop.mockResolvedValue(ok(false));
    svc.createCashMovement.mockResolvedValue({ id: "m1" });
    const body = { date: "2026-11-30", type: "REMIT", channel: "CASH", amount: 120, treasuryAccountId: "acc" };
    expect((await movements.POST(req(body))).status).toBe(201);
    expect(requireCurrentBookshop).toHaveBeenCalledWith("treasury");
    expect(treasury.getActiveTreasuryAccount).toHaveBeenCalledWith("church-obj", "acc");
    expect(treasury.assertTreasuryDateOpen).toHaveBeenCalled();
    treasury.assertTreasuryDateOpen.mockRejectedValueOnce(new ApiError(409, "Mois clôturé"));
    expect((await movements.POST(req(body))).status).toBe(409);
    treasuryActive = false;
    expect((await movements.POST(req(body))).status).toBe(400);
    expect((await movements.POST(req({ ...body, type: "TOP_UP" }))).status).toBe(400);
    treasuryActive = true;
  });

  it("suppression d'un reversement repris : mois clôturé ⇒ 409, rien n'est supprimé", async () => {
    svc.settlementLink.mockResolvedValue({ churchId: "church-obj", date: "2026-10-03", treasuryAccountId: "acc" });
    requireBookshop.mockResolvedValue(ok(true));
    treasury.assertTreasuryDateOpen.mockRejectedValueOnce(new ApiError(409, "Mois clôturé"));
    expect((await settlement.DELETE(req(undefined, "DELETE"), ctx("s1"))).status).toBe(409);
    expect(requireBookshop).toHaveBeenCalledWith("treasury", "church-obj");
    expect(svc.deleteSettlement).not.toHaveBeenCalled();
  });
});
