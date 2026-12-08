import { prisma } from "@/lib/prisma";
import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { canIntakeConvert } from "../_access";
import { searchQuerySchema } from "./contract";

export async function GET(request: Request) {
  try {
    const session = await requireAuth();
    const { churchId, q } = searchQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    if (!(await canIntakeConvert(session, churchId))) throw new ApiError(404, "Introuvable");
    const digits = q.replaceAll(/\D/g, "");
    const words = q.split(/\s+/).filter(Boolean);
    const rows = await prisma.familyIntegrationRequest.findMany({
      where: {
        churchId,
        archivedAt: null,
        OR: [
          ...words.map((w) => ({ OR: [{ firstName: { contains: w } }, { lastName: { contains: w } }] })),
          ...(digits.length >= 4 ? [{ phone: { contains: digits.slice(-8) } }] : []),
        ],
      },
      select: { id: true, firstName: true, lastName: true, phone: true, integrationTrack: true, msdpFollowUp: { select: { id: true } } },
      orderBy: { submittedAt: "desc" },
      take: 10,
    });
    return successResponse(
      rows.map((r) => ({
        id: r.id,
        name: `${r.firstName} ${r.lastName}`,
        phone: r.phone,
        newcomer: r.integrationTrack,
        hasFollowUp: Boolean(r.msdpFollowUp),
      }))
    );
  } catch (error) {
    return errorResponse(error);
  }
}
