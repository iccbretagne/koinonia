/**
 * GET/POST /api/care/notebook/contacts — carnet d'entretiens pastoraux (spec 105, ADR-0039).
 */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { createNotebookContact, listNotebookContacts, requireNotebookAccess } from "@/modules/care";
import { notebookContactCreateSchema } from "./contract";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const churchId = new URL(request.url).searchParams.get("churchId");
    if (!churchId) throw new ApiError(400, "churchId requis");
    await requireNotebookAccess(session, churchId);
    return successResponse(await listNotebookContacts(session, churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const data = notebookContactCreateSchema.parse(await request.json());
    return successResponse(await createNotebookContact(session, data), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
