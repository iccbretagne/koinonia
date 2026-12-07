import { NextResponse } from "next/server";
import { errorResponse, successResponse } from "@/lib/api-utils";
import { paths } from "@/lib/paths";
import { assertBookshopWritable, createQuickLogin, quickLoginStatus } from "@/modules/bookshop";
import { readQuickLoginCookie, setQuickLoginCookie } from "../../quick-login/_cookie";
import { requireTill } from "./_till";

export async function POST(request: Request) {
  try {
    const till = await requireTill(request, 10);
    await assertBookshopWritable(till.churchId);
    const { id, token, deviceSecret, expiresAt } = await createQuickLogin(till.churchId, { tillId: till.id });
    const response = NextResponse.json({ path: paths.bookshop.connexion(token), expiresAt: expiresAt.toISOString(), till: till.name }, { status: 201 });
    setQuickLoginCookie(request, response, id, deviceSecret);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    await requireTill(request, 60);
    const cookie = readQuickLoginCookie(request);
    return successResponse({ status: cookie ? await quickLoginStatus(cookie.id, cookie.secret) : "expired" });
  } catch (error) {
    return errorResponse(error);
  }
}
