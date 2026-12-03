import { describe, it, expect, vi, beforeEach } from "vitest";

const requireBookshop = vi.fn();
const requireCurrentBookshop = vi.fn();
vi.mock("@/modules/bookshop/auth", () => ({ requireBookshop, requireCurrentBookshop }));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: {} }));
const svc = {
  assertBookshopWritable: vi.fn(),
  orderSides: vi.fn(),
  getClientOrder: vi.fn(),
  clientOrderAction: vi.fn(),
  updateOrder: vi.fn(),
  getSupplierOrder: vi.fn(),
  supplyOrderAction: vi.fn(),
  sharedCatalog: vi.fn(),
  shareSupplierId: vi.fn(),
  revokeShare: vi.fn(),
};
vi.mock("@/modules/bookshop", () => svc);

const client = await import("../orders/[id]/route");
const supply = await import("../orders/[id]/supply/route");
const catalog = await import("../catalogs/[supplierId]/route");
const share = await import("../shares/[id]/route");
const id = { params: Promise.resolve({ id: "o1" }) };
const patch = (b: unknown) => new Request("http://x", { method: "PATCH", body: JSON.stringify(b), headers: { "Content-Type": "application/json" } });
const as = (churchId: string) => ({ session: { user: { id: "u1" } }, churchId, access: {} });

describe("routes des commandes entre églises (ADR-0036)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    svc.orderSides.mockResolvedValue({ supplierChurchId: "sup", clientChurchId: "cli" });
    requireBookshop.mockImplementation(async (_cap: string, churchId: string) => as(churchId));
  });

  it("côté invité : garde « order » dans l'église invitée de la commande", async () => {
    svc.clientOrderAction.mockResolvedValue({});
    expect((await client.PATCH(patch({ action: "send" }), id)).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("order", "cli");
    expect(svc.clientOrderAction).toHaveBeenCalledWith("cli", "o1", "send", "u1");
  });

  it("côté fournisseur : garde « manage » dans l'église fournisseur de la commande", async () => {
    svc.supplyOrderAction.mockResolvedValue({});
    expect((await supply.PATCH(patch({ action: "receive" }), id)).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("manage", "sup");
    expect(svc.supplyOrderAction).toHaveBeenCalledWith("sup", "o1", { action: "receive" }, "u1");
    expect((await supply.PATCH(patch({ action: "steal" }), id)).status).toBe(400);
  });

  it("commande inconnue : 404, aucune garde évaluée", async () => {
    svc.orderSides.mockResolvedValue(null);
    expect((await client.GET(new Request("http://x"), id)).status).toBe(404);
    expect((await supply.GET(new Request("http://x"), id)).status).toBe(404);
    expect(requireBookshop).not.toHaveBeenCalled();
  });

  it("catalogue partagé : lu sous la garde de l'église courante (invitée) ; sans partage, 404", async () => {
    requireCurrentBookshop.mockResolvedValue(as("cli"));
    svc.sharedCatalog.mockResolvedValue(null);
    const res = await catalog.GET(new Request("http://x"), { params: Promise.resolve({ supplierId: "sup" }) });
    expect(res.status).toBe(404);
    expect(requireCurrentBookshop).toHaveBeenCalledWith("order");
    expect(requireBookshop).not.toHaveBeenCalled();
    expect(svc.sharedCatalog).toHaveBeenCalledWith("sup", "cli");
  });

  it("retirer un partage : église fournisseur du partage", async () => {
    svc.shareSupplierId.mockResolvedValue("sup");
    expect((await share.DELETE(new Request("http://x", { method: "DELETE" }), { params: Promise.resolve({ id: "s1" }) })).status).toBe(200);
    expect(requireBookshop).toHaveBeenCalledWith("manage", "sup");
    expect(svc.revokeShare).toHaveBeenCalledWith("sup", "s1", "u1");
  });
});
