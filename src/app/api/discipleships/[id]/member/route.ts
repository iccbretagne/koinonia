import { prisma } from "@/lib/prisma";
import { requireChurchPermission, getDiscipleshipScope } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { assertCanChangeMemberEmail } from "@/lib/member-scope";
import { updateSchema } from "./contract";

// PATCH /api/discipleships/[id]/member — mise à jour du profil du disciple
// Accessible au FD (discipleship:manage) pour ses propres disciples,
// et à Super Admin/Admin/Secrétaire (discipleship:manage, non scopé pour ces rôles)
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    const discipleship = await prisma.discipleship.findUnique({
      where: { id },
      select: { discipleId: true, discipleMakerId: true, churchId: true, disciple: { select: { id: true, email: true } } },
    });
    if (!discipleship) throw new ApiError(404, "Relation de discipolat introuvable");

    const session = await requireChurchPermission("discipleship:manage", discipleship.churchId);

    // DISCIPLE_MAKER ne peut modifier que ses propres disciples
    const scope = await getDiscipleshipScope(session, discipleship.churchId);
    if (scope.scoped && discipleship.discipleMakerId !== scope.memberId) {
      throw new ApiError(403, "Vous ne pouvez modifier que vos propres disciples");
    }

    const data = updateSchema.parse(await request.json());

    await assertCanChangeMemberEmail(session, discipleship.churchId, discipleship.disciple, data.email);

    const member = await prisma.member.update({
      where: { id: discipleship.discipleId },
      data: {
        firstName: data.firstName,
        lastName: data.lastName,
        ...(data.email !== undefined ? { email: data.email } : {}),
        ...(data.phone !== undefined ? { phone: data.phone } : {}),
      },
      select: {
        id: true,
        firstName: true,
        lastName: true,
        email: true,
        phone: true,
        departments: { where: { isPrimary: true }, select: { department: { select: { name: true, ministry: { select: { name: true } } } } } },
      },
    });

    await logAudit({
      userId: session.user.id,
      churchId: discipleship.churchId,
      action: "UPDATE",
      entityType: "Member",
      entityId: discipleship.discipleId,
      details: { via: "discipleship", emailChanged: data.email !== undefined && data.email !== discipleship.disciple.email },
    });

    return successResponse(member);
  } catch (error) {
    return errorResponse(error);
  }
}
