import { errorResponse, successResponse } from "@/lib/api-utils";
import { getBookshopSettings, saveBookshopSettings } from "@/modules/bookshop";
import { storefrontSettingsSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET() {
  try {
    const access = await current("manage");
    return successResponse(await getBookshopSettings(access.churchId));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const input = storefrontSettingsSchema.parse(await request.json());
    return successResponse(await saveBookshopSettings(access.churchId, input, userOf(access)));
  } catch (error) {
    return errorResponse(error);
  }
}
