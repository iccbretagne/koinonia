/** Tests — ce qu'un navigateur ouvre directement depuis une URL signée. */
import { describe, it, expect, vi } from "vitest";

const getSignedUrl = vi.fn(async (_client: unknown, command: { input: Record<string, unknown> }) => JSON.stringify(command.input));
vi.mock("@aws-sdk/s3-request-presigner", () => ({ getSignedUrl }));
const { getSignedOriginalUrl, getSignedDownloadUrl } = await import("../services/s3");

describe("URL signées", () => {
  it("images, PDF et vidéos s'ouvrent ; le reste, SVG compris, se télécharge", async () => {
    for (const ext of ["jpg", "PNG", "webp", "pdf", "mp4"]) expect(await getSignedOriginalUrl(`a/b.${ext}`), ext).not.toContain("attachment");
    for (const ext of ["svg", "html", "bin"]) expect(await getSignedOriginalUrl(`a/b.${ext}`), ext).toContain("attachment");
  });

  it("le nom de fichier ne sort pas de ses guillemets", async () => {
    const { ResponseContentDisposition } = JSON.parse(await getSignedDownloadUrl("k", 'a"; x="b.jpg'));
    expect(ResponseContentDisposition).toBe('attachment; filename="a_; x=_b.jpg"');
  });
});
