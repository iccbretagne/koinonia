import { describe, it, expect, vi, beforeEach } from "vitest";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop }));
const requireRateLimit = vi.fn();
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: (...a: unknown[]) => requireRateLimit(...a), RATE_LIMIT_MUTATION: {} }));
const verifyTurnstile = vi.fn();
vi.mock("@/lib/turnstile", () => ({ verifyTurnstile: (...a: unknown[]) => verifyTurnstile(...a) }));
const svc = {
  assertBookshopWritable: vi.fn(),
  storefrontChurch: vi.fn(),
  createReservation: vi.fn(),
  acknowledgeOnlineReservation: vi.fn(),
  reservationChurchId: vi.fn(),
  updateReservation: vi.fn(),
  getReservation: vi.fn(),
  publicCover: vi.fn(),
};
vi.mock("@/modules/bookshop", () => svc);
const canPreviewStorefront = vi.fn();
vi.mock("@/app/librairie/[churchSlug]/_preview", () => ({ canPreviewStorefront: (...a: unknown[]) => canPreviewStorefront(...a) }));

const pub = await import("../public/[churchSlug]/reservations/route");
const cover = await import("../public/[churchSlug]/covers/[bookId]/route");
const one = await import("../reservations/[id]/route");

const body = { customerName: "Marie Dupont", email: "marie@example.org", lines: [{ bookId: "b1", quantity: 2 }], consent: true, turnstileToken: "tok" };
const req = (b: unknown, method = "POST") => new Request("http://x/api", { method, body: JSON.stringify(b), headers: { "Content-Type": "application/json", "x-forwarded-for": "1.2.3.4" } });
const slug = { params: Promise.resolve({ churchSlug: "rennes" }) };

describe("vitrine publique de la librairie (spec 097, lot 5)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.storefrontChurch.mockResolvedValue({ id: "c1", name: "ICC Rennes", slug: "rennes", intro: null });
    verifyTurnstile.mockResolvedValue(true);
    svc.createReservation.mockResolvedValue({ id: "r1" });
  });

  it("réservation acceptée : consentement daté, source vitrine, sans compte, accusé envoyé, débit limité par IP", async () => {
    expect((await pub.POST(req(body), slug)).status).toBe(201);
    expect(requireRateLimit.mock.calls[0][1]).toMatchObject({ prefix: "bookshop-public:1.2.3.4", max: 5 });
    const [churchId, input, opts] = svc.createReservation.mock.calls[0];
    expect(churchId).toBe("c1");
    expect(input).not.toHaveProperty("turnstileToken");
    expect(input).not.toHaveProperty("consent");
    expect(opts).toMatchObject({ source: "ONLINE", userId: null });
    expect(opts.consentAt).toBeInstanceOf(Date);
    expect(svc.acknowledgeOnlineReservation).toHaveBeenCalledWith("c1", "r1");
  });

  it("vitrine coupée ou église inconnue : 404, rien n'est lu ni créé", async () => {
    svc.storefrontChurch.mockResolvedValue(null);
    expect((await pub.POST(req(body), slug)).status).toBe(404);
    expect(verifyTurnstile).not.toHaveBeenCalled();
    expect(svc.createReservation).not.toHaveBeenCalled();
  });

  it("sans consentement ou sans email : 400 ; anti-robot échoué : 400", async () => {
    expect((await pub.POST(req({ ...body, consent: false }), slug)).status).toBe(400);
    expect((await pub.POST(req({ ...body, email: "" }), slug)).status).toBe(400);
    verifyTurnstile.mockResolvedValue(false);
    expect((await pub.POST(req(body), slug)).status).toBe(400);
    expect(svc.createReservation).not.toHaveBeenCalled();
  });

  it("couverture publique : 404 si le service ne la sert pas", async () => {
    svc.publicCover.mockResolvedValue(null);
    expect((await cover.GET(new Request("http://x"), { params: Promise.resolve({ churchSlug: "rennes", bookId: "b1" }) })).status).toBe(404);
    svc.publicCover.mockResolvedValue(Buffer.from("img"));
    const res = await cover.GET(new Request("http://x"), { params: Promise.resolve({ churchSlug: "rennes", bookId: "b1" }) });
    expect(res.headers.get("Content-Type")).toBe("image/webp");
  });

  it("couverture en aperçu : servie à un responsable seulement, jamais en cache partagé", async () => {
    const params = { params: Promise.resolve({ churchSlug: "rennes", bookId: "b1" }) };
    svc.publicCover.mockImplementation(async (_s: string, _b: string, preview?: boolean) => (preview ? Buffer.from("img") : null));
    canPreviewStorefront.mockResolvedValue(false);
    expect((await cover.GET(new Request("http://x"), params)).status).toBe(404);
    canPreviewStorefront.mockResolvedValue(true);
    const res = await cover.GET(new Request("http://x"), { params: Promise.resolve({ churchSlug: "rennes", bookId: "b1" }) });
    expect(res.status).toBe(200);
    expect(res.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("équipe : l'église qui fait foi est celle de la réservation (sell)", async () => {
    svc.reservationChurchId.mockResolvedValue("church-obj");
    requireBookshop.mockResolvedValue({ session: { user: { id: "u1" } }, churchId: "church-obj", access: { sell: true } });
    svc.updateReservation.mockResolvedValue({ id: "r1" });
    expect((await one.PATCH(req({ status: "READY" }, "PATCH"), { params: Promise.resolve({ id: "r1" }) })).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("sell", "church-obj");
    expect(svc.updateReservation).toHaveBeenCalledWith("church-obj", "r1", { status: "READY" }, "u1");
    svc.reservationChurchId.mockResolvedValue(null);
    expect((await one.GET(new Request("http://x"), { params: Promise.resolve({ id: "zz" }) })).status).toBe(404);
  });
});
