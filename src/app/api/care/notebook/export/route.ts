/** GET /api/care/notebook/export — PDF individuel ou groupé de ses notes (spec 105). */
import { requireAuth } from "@/lib/auth";
import { errorResponse } from "@/lib/api-utils";
import { exportNotebook, requireNotebookAccess } from "@/modules/care";
import { notebookExportSchema } from "@/modules/care/schemas";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const q = new URL(request.url).searchParams;
    const input = notebookExportSchema.parse({
      churchId: q.get("churchId") ?? "",
      contactIds: (q.get("contactIds") ?? "").split(",").filter(Boolean),
      from: q.get("from") || undefined,
      to: q.get("to") || undefined,
      format: q.get("format") || undefined,
    });
    await requireNotebookAccess(session, input.churchId);
    const file = await exportNotebook(session, input);
    return new Response(new Uint8Array(file.body), {
      headers: {
        "Content-Type": file.contentType,
        "Content-Disposition": `attachment; filename="${file.filename}"`,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
