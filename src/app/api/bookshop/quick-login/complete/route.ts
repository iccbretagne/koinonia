import { errorResponse } from "@/lib/api-utils";
import { current, limit } from "../../_shared";
import { openSellerSession } from "../_open";

export async function POST(request: Request) {
  try {
    const access = await current("sell");
    await limit(request, access);
    return await openSellerSession(request, { churchId: access.churchId });
  } catch (error) {
    return errorResponse(error);
  }
}
