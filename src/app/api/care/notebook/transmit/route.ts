/** POST /api/care/notebook/transmit — copie de notes chez un autre accompagnant (spec 105). */
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { transmitNotebookNotes } from "@/modules/care";
import { notebookTransmitSchema } from "./contract";

export async function POST(request: Request) {
  try {
    const session = await requireAuth();
    const data = notebookTransmitSchema.parse(await request.json());
    return successResponse(await transmitNotebookNotes(session, data));
  } catch (error) {
    return errorResponse(error);
  }
}
