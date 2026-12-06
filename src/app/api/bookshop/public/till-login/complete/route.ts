import { errorResponse } from "@/lib/api-utils";
import { touchTill } from "@/modules/bookshop";
import { openSellerSession } from "../../../quick-login/_open";
import { requireTill } from "../_till";

export async function POST(request: Request) {
  try {
    const till = await requireTill(request, 10);
    const response = await openSellerSession(request, { churchId: till.churchId, tillId: till.id });
    await touchTill(till.id);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
