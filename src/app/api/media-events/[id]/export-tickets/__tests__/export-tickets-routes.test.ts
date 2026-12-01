/**
 * Tests — routes à session des tickets d'export (spec 096) : liste (accès galerie dans l'église
 * de l'événement, sinon 404 ; tous pour media:manage, sinon les siens), révocation (auteur ou
 * media:manage, église de l'événement).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const session = { user: { id: "u1" } };
const perms = new Set<string>();
const gallery = { ok: true };
const auth = {
  resolveChurchId: vi.fn(async () => "c1"),
  requireAuth: vi.fn(async () => session),
  canMediaGallery: vi.fn(async () => gallery.ok),
  hasChurchPermission: vi.fn(async (_s: unknown, p: string) => perms.has(p)),
};
vi.mock("@/lib/auth", () => auth);
const media = {
  listEventExportTickets: vi.fn(async () => [] as unknown[]),
  getExportTicket: vi.fn(),
  revokeExportTicket: vi.fn(async () => true),
};
vi.mock("@/modules/media", () => media);

const { GET } = await import("../route");
const { DELETE } = await import("../[ticketId]/route");

const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

beforeEach(() => {
  vi.clearAllMocks();
  perms.clear();
  gallery.ok = true;
});

describe("GET /api/media-events/[id]/export-tickets", () => {
  it("accès galerie : ses tickets seulement ; media:manage : tous ; forme rendue telle quelle", async () => {
    const view = { id: "t1", author: { id: "u1", name: "Marie" }, createdAt: "x", expiresAt: "y", maxFiles: 10, served: 2, written: 1, present: 1, errors: 0, state: "ACTIVE" };
    media.listEventExportTickets.mockResolvedValue([view]);
    const res = await GET(new Request("https://k.test"), params({ id: "me1" }));
    expect(await res.json()).toEqual([view]);
    expect(auth.canMediaGallery).toHaveBeenCalledWith(session, "c1");
    expect(media.listEventExportTickets).toHaveBeenLastCalledWith("me1", { createdById: "u1" });
    perms.add("media:manage");
    await GET(new Request("https://k.test"), params({ id: "me1" }));
    expect(media.listEventExportTickets).toHaveBeenLastCalledWith("me1", {});
  });

  it("sans accès à la galerie dans l'église de l'événement : 404, rien de lu", async () => {
    gallery.ok = false;
    expect((await GET(new Request("https://k.test"), params({ id: "me1" }))).status).toBe(404);
    expect(media.listEventExportTickets).not.toHaveBeenCalled();
  });
});

describe("DELETE /api/media-events/[id]/export-tickets/[ticketId]", () => {
  const ticket = { id: "t1", mediaEventId: "me1", churchId: "c1", createdById: "u1" };

  it("auteur : révoque", async () => {
    media.getExportTicket.mockResolvedValue(ticket);
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(200);
    expect(media.revokeExportTicket).toHaveBeenCalledWith("t1", "u1");
  });

  it("autre compte sans media:manage : 403 ; avec media:manage : révoque", async () => {
    media.getExportTicket.mockResolvedValue({ ...ticket, createdById: "u2" });
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(403);
    expect(media.revokeExportTicket).not.toHaveBeenCalled();
    perms.add("media:manage");
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(200);
    expect(auth.hasChurchPermission).toHaveBeenCalledWith(session, "media:manage", "c1");
  });

  it("ticket d'un autre événement ou inconnu : 404", async () => {
    media.getExportTicket.mockResolvedValue({ ...ticket, mediaEventId: "me-other" });
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(404);
    media.getExportTicket.mockResolvedValue(null);
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(404);
  });
});
