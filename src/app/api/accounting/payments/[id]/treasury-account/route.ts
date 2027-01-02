import { requireAuth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { setPaymentTreasuryAccount } from "@/modules/accounting";
import { accountingAccessFor } from "../../../_access";
import { validatePaymentAccountChange } from "../../../_treasury";
import { treasuryAccountSchema } from "./contract";

export async function PUT(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const payment = await prisma.financialPayment.findUnique({ where: { id }, select: { request: { select: { churchId: true } } } });
    const { churchId, permissions } = await accountingAccessFor(session, payment?.request.churchId);
    if (!permissions.has("accounting:manage")) throw new ApiError(403, "Accès refusé");

    const body = treasuryAccountSchema.parse(await request.json());
    const result = await setPaymentTreasuryAccount(id, body.treasuryAccountId, { id: session.user.id!, churchId }, (input) =>
      validatePaymentAccountChange(churchId, input)
    );
    return successResponse(result);
  } catch (error) {
    return errorResponse(error);
  }
}
