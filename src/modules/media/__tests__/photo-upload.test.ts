/**
 * Tests — dépôt d'une photo d'événement depuis la quarantaine (spec 095) : contrôle du contenu
 * réel (format lu par sharp, taille réelle, empreinte), nom en NFC, statut validé pour l'import,
 * quarantaine supprimée dans tous les cas.
 */
import { createHash } from "node:crypto";
import sharp from "sharp";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const storage = {
  getObjectSize: vi.fn(async (_k: string): Promise<number | null> => 1000),
  downloadFile: vi.fn(async (_k: string): Promise<Buffer> => Buffer.alloc(0)),
  uploadFile: vi.fn(async () => {}),
  deleteMediaFile: vi.fn(async (_k: string) => {}),
  getPhotoOriginalKey: (e: string, p: string, ext: string) => `photos/${e}/${p}.${ext}`,
  getPhotoThumbnailKey: (e: string, p: string) => `photos/${e}/${p}-thumb.webp`,
};
vi.mock("@/modules/storage", () => storage);

const u = await import("../services/photo-upload");

const jpeg = await sharp({ create: { width: 8, height: 6, channels: 3, background: "#808080" } }).jpeg().toBuffer();
const gif = await sharp({ create: { width: 8, height: 6, channels: 3, background: "#808080" } }).gif().toBuffer();
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const input = { mediaEventId: "me1", quarantineKey: "quarantine/me1/x.jpg", filename: "Café.jpg", declaredMimeType: "image/jpeg" };

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.mediaPhoto.create.mockImplementation(async ({ data }: { data: object }) => ({ id: "p1", ...data }));
  prismaMock.mediaPhoto.update.mockImplementation(async ({ data }: { data: object }) => ({ id: "p1", ...data }));
});

describe("storeEventPhoto", () => {
  it("écran : photo PENDING, taille réelle, empreinte, nom NFC ; quarantaine supprimée", async () => {
    storage.downloadFile.mockResolvedValue(jpeg);
    const out = await u.storeEventPhoto(input);
    expect("photo" in out).toBe(true);
    const data = prismaMock.mediaPhoto.create.mock.calls[0][0].data;
    expect(data).toMatchObject({ status: "PENDING", size: jpeg.length, contentHash: sha(jpeg), validatedBy: null, validatedAt: null });
    expect(data.filename).toBe("Café.jpg".normalize("NFC"));
    expect(storage.uploadFile).toHaveBeenCalledTimes(2);
    expect(storage.deleteMediaFile).toHaveBeenCalledWith(input.quarantineKey);
  });

  it("import : APPROVED, validatedAt et validatedBy = auteur", async () => {
    storage.downloadFile.mockResolvedValue(jpeg);
    const at = new Date("2099-01-01T00:00:00Z");
    await u.storeEventPhoto({ ...input, expectedHash: sha(jpeg).toUpperCase(), approve: { by: "u1", at } });
    expect(prismaMock.mediaPhoto.create.mock.calls[0][0].data).toMatchObject({ status: "APPROVED", validatedBy: "u1", validatedAt: at });
  });

  it("GIF déguisé en JPEG : refusé sur le contenu, rien de créé, quarantaine supprimée", async () => {
    storage.downloadFile.mockResolvedValue(gif);
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_NOT_A_PHOTO });
    expect(prismaMock.mediaPhoto.create).not.toHaveBeenCalled();
    expect(storage.deleteMediaFile).toHaveBeenCalledWith(input.quarantineKey);
  });

  it("objet trop lourd : refusé sans être chargé, quarantaine supprimée", async () => {
    storage.getObjectSize.mockResolvedValueOnce(50 * 1024 * 1024 + 1);
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_TOO_LARGE });
    expect(storage.downloadFile).not.toHaveBeenCalled();
    expect(storage.deleteMediaFile).toHaveBeenCalledWith(input.quarantineKey);
  });

  it("objet absent : refusé", async () => {
    storage.getObjectSize.mockResolvedValueOnce(null);
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_NOT_FOUND });
  });

  it("contenu quelconque : refusé", async () => {
    storage.downloadFile.mockResolvedValue(Buffer.from("not an image"));
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_NOT_A_PHOTO });
  });

  it("empreinte différente de celle annoncée : refusé", async () => {
    storage.downloadFile.mockResolvedValue(jpeg);
    expect(await u.storeEventPhoto({ ...input, expectedHash: "0".repeat(64) })).toEqual({ rejected: u.REJECT_HASH_MISMATCH });
    expect(prismaMock.mediaPhoto.create).not.toHaveBeenCalled();
    expect(storage.deleteMediaFile).toHaveBeenCalled();
  });

  it("taille réelle au-delà de 50 Mo : refusé quelle que soit la taille annoncée", async () => {
    storage.downloadFile.mockResolvedValue(Buffer.alloc(50 * 1024 * 1024 + 1));
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_TOO_LARGE });
    expect(storage.deleteMediaFile).toHaveBeenCalled();
  });

  it("fichier absent de la quarantaine : refusé", async () => {
    storage.downloadFile.mockRejectedValue(new Error("NoSuchKey"));
    expect(await u.storeEventPhoto(input)).toEqual({ rejected: u.REJECT_NOT_FOUND });
    expect(storage.deleteMediaFile).toHaveBeenCalled();
  });
});
