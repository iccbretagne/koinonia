import { errorResponse, successResponse } from "@/lib/api-utils";
import { createPublisherSite, listPublisherSites } from "@/modules/bookshop";
import { publisherSiteInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const { churchId } = await current("manage");
    return successResponse({ sites: await listPublisherSites(churchId) });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const input = publisherSiteInputSchema.parse(await request.json());
    return successResponse(await createPublisherSite(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
