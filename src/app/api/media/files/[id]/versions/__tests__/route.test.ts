/** Tests — une nouvelle version suit les mêmes règles que le premier dépôt. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/auth", () => ({
  requireMediaAccess: vi.fn(),
  requireMediaUploadAccess: vi.fn().mockResolvedValue({ user: { id: "u1" } }),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const { validateMediaFile, MAX_FILE_SIZE } = await vi.importActual<typeof import("@/modules/media/services/files")>("@/modules/media/services/files");
const signPut = vi.fn(async (_key: string, _type: string, _exp?: number) => "https://s3.example.com/put");
vi.mock("@/modules/media", () => ({
  getVersionOriginalKey: (id: string, v: number, ext: string) => `media-files/${id}/v${v}/original.${ext}`,
  getSignedOriginalUrl: vi.fn(),
  getSignedPutUrl: signPut,
  validateMediaFile,
}));

const { POST } = await import("../route");
const post = (body: object) =>
  POST(new Request("http://localhost", { method: "POST", body: JSON.stringify({ filename: "a.png", contentType: "image/png", size: 10, ...body }) }), {
    params: Promise.resolve({ id: "f1" }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.mediaFile.findUnique.mockResolvedValue({ id: "f1", type: "VISUAL", mediaEventId: null, mediaEvent: null, mediaProject: { churchId: "c1" } } as never);
  prismaMock.mediaFileVersion.findFirst.mockResolvedValue({ versionNumber: 1 } as never);
  prismaMock.mediaFileVersion.create.mockResolvedValue({ id: "v2" } as never);
});

describe("POST /api/media/files/[id]/versions", () => {
  it("signe la version suivante avec le type annoncé", async () => {
    expect((await post({})).status).toBe(201);
    expect(signPut).toHaveBeenCalledWith("media-files/f1/v2/original.png", "image/png", 3600);
  });

  it.each([{ contentType: "text/html", filename: "a.html" }, { size: MAX_FILE_SIZE + 1 }])("refuse %o sans rien créer", async (body) => {
    expect((await post(body)).status).toBe(400);
    expect(prismaMock.mediaFileVersion.create).not.toHaveBeenCalled();
    expect(signPut).not.toHaveBeenCalled();
  });
});
