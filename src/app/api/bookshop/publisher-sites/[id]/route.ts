import { errorResponse, successResponse } from "@/lib/api-utils";
import { deletePublisherSite, publisherSiteChurchId, updatePublisherSite } from "@/modules/bookshop";
import { publisherSiteUpdateSchema } from "@/modules/bookshop/schemas";
import { forObject, limit, userOf } from "../../_shared";

type Ctx = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await publisherSiteChurchId(id), "manage", "Boutique introuvable");
    await limit(request, access);
    const input = publisherSiteUpdateSchema.parse(await request.json());
    return successResponse(await updatePublisherSite(access.churchId, id, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(request: Request, { params }: Ctx) {
  try {
    const { id } = await params;
    const access = await forObject(await publisherSiteChurchId(id), "manage", "Boutique introuvable");
    await limit(request, access);
    await deletePublisherSite(access.churchId, id, userOf(access));
    return successResponse({ deleted: true });
  } catch (error) {
    return errorResponse(error);
  }
}
