import { cookies } from "next/headers";
import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { FINANCE_CHURCH_COOKIE, steeredChurches } from "@/lib/finance-access";
import { contextSchema } from "@/modules/finance-delegation/schemas";

export async function PUT(request: Request) {
  try {
    const session = await requireAuth();
    const { churchId } = contextSchema.parse(await request.json());
    const current = await getCurrentChurchId(session);
    if (!current) throw new ApiError(400, "Aucune église sélectionnée");
    const store = await cookies();
    if (!churchId || churchId === current) {
      store.delete(FINANCE_CHURCH_COOKIE);
      return successResponse({ churchId: current });
    }
    if (!(await steeredChurches(session, current)).some((s) => s.churchId === churchId)) {
      throw new ApiError(403, "Vous ne tenez pas les comptes de cette église");
    }
    // Cookie de session : le pilotage ne survit pas à la fermeture du navigateur.
    store.set(FINANCE_CHURCH_COOKIE, churchId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
    });
    return successResponse({ churchId });
  } catch (error) {
    return errorResponse(error);
  }
}
