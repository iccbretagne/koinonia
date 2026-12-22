/** PATCH/DELETE /api/care/notebook/notes/[id] — une note de son carnet (spec 105). */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { deleteNotebookNote, updateNotebookNote } from "@/modules/care";
import { notebookNoteSchema } from "./contract";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    const data = notebookNoteSchema.parse(await request.json());
    await updateNotebookNote(session, id, data);
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    await deleteNotebookNote(session, id);
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
