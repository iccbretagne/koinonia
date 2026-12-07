import { NextResponse } from "next/server";
import { errorResponse, successResponse } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { listTills, registerTill } from "@/modules/bookshop";
import { tillInputSchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";
import { readTillCookie, setTillCookie } from "../quick-login/_cookie";

export async function GET(request: Request) {
  try {
    const access = await current("manage");
    const mine = readTillCookie(request.headers.get("cookie"));
    return successResponse(await listTills(access.churchId, mine && { id: mine.id, key: mine.secret }));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("manage");
    await limit(request, access);
    const { name } = tillInputSchema.parse(await request.json());
    const { id, key } = await registerTill(access.churchId, name, userOf(access));
    await logAudit({ userId: userOf(access), churchId: access.churchId, action: "CREATE", entityType: "BookshopTill", entityId: id, details: { name } });
    const response = NextResponse.json({ id }, { status: 201 });
    setTillCookie(request, response, id, key);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}
