/**
 * Tests — routes à session des tickets d'import (spec 095) et confirmation de l'écran : liste
 * (tous pour media:manage, sinon les siens), révocation (auteur ou media:manage, église de
 * l'événement), refus du contenu à l'écran en 400.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";

const session = { user: { id: "u1" } };
const perms = new Set<string>();
const auth = {
  resolveChurchId: vi.fn(async () => "c1"),
  requireAuth: vi.fn(async () => session),
  requireMediaAccess: vi.fn(async () => session),
  requireMediaUploadAccess: vi.fn(async () => session),
  hasChurchPermission: vi.fn(async (_s: unknown, p: string) => perms.has(p)),
};
vi.mock("@/lib/auth", () => auth);
const media = {
  listEventImportTickets: vi.fn(async () => []),
  getImportTicket: vi.fn(),
  revokeImportTicket: vi.fn(async () => true),
  storeEventPhoto: vi.fn(),
  validatePhotoFile: vi.fn(),
  getExtensionFromMimeType: () => "jpg",
  getQuarantineKey: (e: string, q: string, ext: string) => `quarantine/${e}/${q}.${ext}`,
};
vi.mock("@/modules/media", () => media);

const { GET } = await import("../route");
const { DELETE } = await import("../[ticketId]/route");
const { POST: confirmScreen } = await import("../../photos/confirm/route");

const params = <T,>(p: T) => ({ params: Promise.resolve(p) });

beforeEach(() => {
  vi.clearAllMocks();
  perms.clear();
});

describe("GET /api/media-events/[id]/import-tickets", () => {
  it("équipe Photos : ses tickets seulement ; media:manage : tous", async () => {
    await GET(new Request("https://k.test"), params({ id: "me1" }));
    expect(auth.requireMediaAccess).toHaveBeenCalledWith("c1", "PHOTOS");
    expect(media.listEventImportTickets).toHaveBeenLastCalledWith("me1", { createdById: "u1" });
    perms.add("media:manage");
    await GET(new Request("https://k.test"), params({ id: "me1" }));
    expect(media.listEventImportTickets).toHaveBeenLastCalledWith("me1", {});
  });
});

describe("DELETE /api/media-events/[id]/import-tickets/[ticketId]", () => {
  const ticket = { id: "t1", mediaEventId: "me1", churchId: "c1", createdById: "u1" };

  it("auteur : révoque", async () => {
    media.getImportTicket.mockResolvedValue(ticket);
    const res = await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }));
    expect(res.status).toBe(200);
    expect(media.revokeImportTicket).toHaveBeenCalledWith("t1", "u1");
  });

  it("autre compte sans media:manage : 403 ; avec media:manage (église de l'événement) : révoque", async () => {
    media.getImportTicket.mockResolvedValue({ ...ticket, createdById: "u2" });
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(403);
    expect(media.revokeImportTicket).not.toHaveBeenCalled();
    perms.add("media:manage");
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(200);
    expect(auth.hasChurchPermission).toHaveBeenCalledWith(session, "media:manage", "c1");
  });

  it("ticket d'un autre événement ou inconnu : 404", async () => {
    media.getImportTicket.mockResolvedValue({ ...ticket, mediaEventId: "me-other" });
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(404);
    media.getImportTicket.mockResolvedValue(null);
    expect((await DELETE(new Request("https://k.test"), params({ id: "me1", ticketId: "t1" }))).status).toBe(404);
  });
});

describe("POST /api/media-events/[id]/photos/confirm (écran)", () => {
  const Q = "3f1c2a4e-5b6d-4e7f-8a9b-0c1d2e3f4a5b";
  const body = { quarantineId: Q, filename: "a.jpg", mimeType: "image/jpeg", size: 10 };
  const post = () =>
    confirmScreen(new Request("https://k.test", { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }), params({ id: "me1" }));

  it("photo créée en attente (pas de validation automatique) : 201", async () => {
    media.storeEventPhoto.mockResolvedValue({ photo: { id: "p1", filename: "a.jpg" } });
    const res = await post();
    expect(res.status).toBe(201);
    expect(await res.json()).toEqual({ id: "p1", filename: "a.jpg" });
    const input = media.storeEventPhoto.mock.calls[0][0];
    expect(input).toMatchObject({ mediaEventId: "me1", quarantineKey: `quarantine/me1/${Q}.jpg` });
    expect(input.approve).toBeUndefined();
  });

  it("contenu refusé : 400 avec le motif", async () => {
    media.storeEventPhoto.mockResolvedValue({ rejected: "Contenu non reconnu comme une photo JPEG, PNG ou WebP" });
    const res = await post();
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("Contenu non reconnu comme une photo JPEG, PNG ou WebP");
  });
});
