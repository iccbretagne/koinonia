import { getCurrentChurchId, requireAuth, requireChurchAccess, requireChurchPermission } from "@/lib/auth";
import { ApiError, errorResponse, successResponse } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { putSchema } from "./contract";

async function currentChurch() {
  const churchId = await getCurrentChurchId(await requireAuth());
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  return churchId;
}

export async function PUT(request: Request) {
  try {
    const churchId = await currentChurch();
    const { role, order, hidden } = putSchema.parse(await request.json());
    const layout = { order, hidden };
    if (role) {
      const session = await requireChurchPermission("church:settings", churchId);
      const row = await prisma.homeLayoutSetting.upsert({
        where: { churchId_role: { churchId, role } },
        create: { churchId, role, layout },
        update: { layout },
      });
      await logAudit({ userId: session.user.id, churchId, action: "UPDATE", entityType: "HomeLayout", entityId: row.id, details: { role, order, hidden } });
    } else {
      const session = await requireChurchAccess(churchId);
      const userId = session.user.id;
      await prisma.homeLayoutSetting.upsert({
        where: { churchId_userId: { churchId, userId } },
        create: { churchId, userId, layout },
        update: { layout },
      });
    }
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE() {
  try {
    const churchId = await currentChurch();
    const session = await requireChurchAccess(churchId);
    await prisma.homeLayoutSetting.deleteMany({ where: { churchId, userId: session.user.id } });
    return successResponse({ ok: true });
  } catch (error) {
    return errorResponse(error);
  }
}
