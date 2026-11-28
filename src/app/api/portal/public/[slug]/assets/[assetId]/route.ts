import { errorResponse } from "@/lib/api-utils";
import { requireRateLimit, getClientIp } from "@/lib/rate-limit";
import { readPublishedAsset } from "@/modules/portal";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string; assetId: string }> }) {
  try {
    requireRateLimit(request, { prefix: `portal-asset:${getClientIp(request)}`, windowMs: 60_000, max: 300 });
    const { slug, assetId } = await params;
    const w = Number(new URL(request.url).searchParams.get("w"));
    const asset = await readPublishedAsset(slug, assetId, Number.isInteger(w) && w > 0 ? w : undefined);
    if (!asset) return Response.json({ error: "Introuvable" }, { status: 404 });
    return new Response(new Uint8Array(asset.buffer), {
      // Cache court : un retrait d'urgence doit se voir vite.
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=300", "X-Content-Type-Options": "nosniff" },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
