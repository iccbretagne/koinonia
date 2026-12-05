import { errorResponse, successResponse } from "@/lib/api-utils";
import { createBook, listBooks } from "@/modules/bookshop";
import { bookInputSchema } from "@/modules/bookshop/schemas";
import { boolParam, current, limit, userOf } from "../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const sp = new URL(request.url).searchParams;
    const books = await listBooks(churchId, { q: sp.get("q") ?? undefined, active: boolParam(sp.get("active")), category: sp.get("category") ?? undefined });
    return successResponse({ books });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const input = bookInputSchema.parse(await request.json());
    return successResponse(await createBook(access.churchId, input, userOf(access)), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
