import { errorResponse, successResponse } from "@/lib/api-utils";
import { requireSuperAdmin } from "@/lib/auth";
import { createDirectDelegation } from "@/modules/finance-delegation";
import { directSchema } from "@/modules/finance-delegation/schemas";

export async function POST(request: Request) {
  try {
    const session = await requireSuperAdmin();
    const input = directSchema.parse(await request.json());
    return successResponse(await createDirectDelegation(input, session.user.id!), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
