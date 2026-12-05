import { errorResponse, successResponse } from "@/lib/api-utils";
import { assertBookshopWritable, revokeShare, shareSupplierId } from "@/modules/bookshop";
import { forObject, userOf } from "../../_shared";

type Ctx = { params: Promise<{ id: string }> };

export async function DELETE(_request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await shareSupplierId(id), "manage", "Partage introuvable");
    await assertBookshopWritable(access.churchId);
    await revokeShare(access.churchId, id, userOf(access));
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
