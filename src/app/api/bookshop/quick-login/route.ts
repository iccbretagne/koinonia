import { NextResponse } from "next/server";
import { errorResponse, successResponse } from "@/lib/api-utils";
import { paths } from "@/lib/paths";
import { createQuickLogin, quickLoginStatus } from "@/modules/bookshop";
import { current, limit, userOf } from "../_shared";
import { readQuickLoginCookie, setQuickLoginCookie } from "./_cookie";

export async function POST(request: Request) {
  try {
    const access = await current("sell");
    await limit(request, access);
    const { id, token, deviceSecret, expiresAt } = await createQuickLogin(access.churchId, { userId: userOf(access) });
    const response = NextResponse.json({ path: paths.bookshop.connexion(token), expiresAt: expiresAt.toISOString() }, { status: 201 });
    setQuickLoginCookie(request, response, id, deviceSecret);
    return response;
  } catch (error) {
    return errorResponse(error);
  }
}

export async function GET(request: Request) {
  try {
    await current("sell");
    const cookie = readQuickLoginCookie(request);
    return successResponse({ status: cookie ? await quickLoginStatus(cookie.id, cookie.secret) : "expired" });
  } catch (error) {
    return errorResponse(error);
  }
}
