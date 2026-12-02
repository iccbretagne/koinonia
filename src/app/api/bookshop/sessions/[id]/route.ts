import { errorResponse, successResponse } from "@/lib/api-utils";
import { getSession, listSales, sessionChurchId } from "@/modules/bookshop";
import { forObject } from "../../_shared";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params;
    const { churchId } = await forObject(await sessionChurchId(id), "view", "Session introuvable");
    const [session, sales] = await Promise.all([getSession(churchId, id), listSales(churchId, { sessionId: id })]);
    return successResponse({ session, sales });
  } catch (error) {
    return errorResponse(error);
  }
}
