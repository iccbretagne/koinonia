import { describe, it, expect, vi, beforeEach } from "vitest";
import { ApiError } from "@/lib/errors";

const guards = vi.hoisted(() => ({ requireCurrentGuideRead: vi.fn(), requireCurrentGuideEdit: vi.fn() }));
vi.mock("@/modules/integration/auth", () => guards);
const guide = vi.hoisted(() => ({ readGuideAsset: vi.fn(), deleteGuideAsset: vi.fn(), getPublishedGuide: vi.fn(), listGuideAssets: vi.fn(), uploadGuideAsset: vi.fn() }));
vi.mock("@/modules/integration", () => guide);

import { GET as getAsset } from "../assets/[assetId]/route";
import { GET as listAssets } from "../assets/route";
import { GET as getGuide } from "../route";

const request = new Request("http://k.test/api/integration/guide/assets/a1");
const params = { params: Promise.resolve({ assetId: "a1" }) };

beforeEach(() => {
  vi.clearAllMocks();
  guards.requireCurrentGuideRead.mockResolvedValue({ churchId: "church-1", access: { read: true, edit: false } });
});

describe("routes du guide du conseiller (spec 094)", () => {
  it("lien direct sans droit de lecture : 404, le fichier n'est pas lu", async () => {
    guards.requireCurrentGuideRead.mockRejectedValue(new ApiError(404, "Guide introuvable"));
    expect((await getAsset(request, params)).status).toBe(404);
    expect((await getGuide()).status).toBe(404);
    expect(guide.readGuideAsset).not.toHaveBeenCalled();
    expect(guide.getPublishedGuide).not.toHaveBeenCalled();
  });

  it("PDF : pièce jointe, jamais mis en cache, droits revérifiés à chaque appel", async () => {
    guide.readGuideAsset.mockResolvedValue({ buffer: Buffer.from("%PDF-1.7"), kind: "pdf", name: 'Fiche "été"\r\n' });
    const response = await getAsset(request, params);
    await getAsset(request, params);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;/);
    expect(response.headers.get("Content-Disposition")).not.toMatch(/[\r\n]/);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(guards.requireCurrentGuideRead).toHaveBeenCalledTimes(2);
    expect(guide.readGuideAsset).toHaveBeenCalledWith("church-1", "a1", expect.objectContaining({ editor: false }));
  });

  it("nom de fichier : ' ( ) * encodés (RFC 8187)", async () => {
    guide.readGuideAsset.mockResolvedValue({ buffer: Buffer.from("%PDF-1.7"), kind: "pdf", name: "L'accueil (v2)*" });
    expect((await getAsset(request, params)).headers.get("Content-Disposition")).toBe("attachment; filename*=UTF-8''L%27accueil%20%28v2%29%2A.pdf");
  });

  it("bibliothèque des fichiers : jamais mise en cache", async () => {
    guards.requireCurrentGuideEdit.mockResolvedValue({ churchId: "church-1" });
    guide.listGuideAssets.mockResolvedValue([]);
    expect((await listAssets()).headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("image : privée et jamais mise en cache ; fichier absent ou hors version publiée : 404", async () => {
    guide.readGuideAsset.mockResolvedValue({ buffer: Buffer.from("webp"), kind: "image", name: "" });
    const response = await getAsset(request, params);
    expect(response.headers.get("Content-Type")).toBe("image/webp");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    guide.readGuideAsset.mockResolvedValue(null);
    expect((await getAsset(request, params)).status).toBe(404);
  });

  it("contenu publié : jamais mis en cache", async () => {
    guide.getPublishedGuide.mockResolvedValue(null);
    expect((await getGuide()).headers.get("Cache-Control")).toBe("private, no-store");
  });
});
