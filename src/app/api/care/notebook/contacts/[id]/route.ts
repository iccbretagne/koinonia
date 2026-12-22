/**
 * GET/PATCH/DELETE /api/care/notebook/contacts/[id] — une personne du carnet (spec 105).
 * L'objet n'est lu que si la session en est l'auteur : 404 sinon, quel que soit le rôle.
 */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { deleteNotebookContact, getNotebookContact, renameNotebookContact } from "@/modules/care";
import { notebookContactRenameSchema } from "./contract";

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    return successResponse(await getNotebookContact(session, id));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    const { name } = notebookContactRenameSchema.parse(await request.json());
    await renameNotebookContact(session, id, name);
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const session = await requireAuth();
    await deleteNotebookContact(session, id);
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
