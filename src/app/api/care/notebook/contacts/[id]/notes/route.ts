/** POST /api/care/notebook/contacts/[id]/notes — nouvelle note d'entretien (spec 105). */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { createNotebookNote } from "@/modules/care";
import { notebookNoteSchema } from "./contract";

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    const data = notebookNoteSchema.parse(await request.json());
    return successResponse(await createNotebookNote(session, id, data), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
