import { prisma } from "@/lib/prisma";
import { resolveChurchId, requireChurchPermission, hasChurchPermission } from "@/lib/auth";
import type { Session } from "next-auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { updateSchema } from "./contract";

/**
 * Le compte (ou l'email, qui rattache le compte) d'un profil décide de qui lit les églises que ce
 * profil supervise. S'il en supervise une autre que la sienne, ce choix dépasse l'Admin de son
 * église : réservé à qui désigne les superviseurs (`church:manage`).
 */
async function assertCanChangeHolder(session: Session, profileId: string, churchId: string) {
  const others = await prisma.church.count({ where: { supervisorProfileId: profileId, id: { not: churchId } } });
  if (others === 0 || (await hasChurchPermission(session, "church:manage", churchId))) return;
  throw new ApiError(403, "Ce profil supervise une autre église : ce changement est réservé à l'administration de la plateforme");
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const churchId = await resolveChurchId("pastoralProfile", id);
    const session = await requireChurchPermission("church:settings", churchId);

    const body = await request.json();
    const data = updateSchema.parse(body);

    if (data.userId !== undefined || data.email !== undefined) {
      const current = await prisma.pastoralProfile.findUnique({ where: { id }, select: { userId: true, email: true } });
      const holderChanged =
        (data.userId !== undefined && data.userId !== current?.userId) ||
        (data.email !== undefined && data.email !== current?.email);
      if (holderChanged) await assertCanChangeHolder(session, id, churchId);
    }

    if (data.userId) {
      const role = await prisma.userChurchRole.findFirst({
        where: { userId: data.userId, churchId },
        select: { id: true },
      });
      if (!role) throw new ApiError(400, "Utilisateur introuvable ou n'appartient pas à cette église");
    }

    const profile = await prisma.pastoralProfile.update({
      where: { id },
      data: {
        ...(data.name !== undefined && { name: data.name }),
        ...(data.email !== undefined && { email: data.email }),
        ...(data.role !== undefined && { role: data.role }),
        ...(data.userId !== undefined && { userId: data.userId }),
      },
    });

    await logAudit({
      userId: session.user.id,
      churchId,
      action: "UPDATE",
      entityType: "PastoralProfile",
      entityId: id,
      details: data,
    });

    return successResponse(profile);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const churchId = await resolveChurchId("pastoralProfile", id);
    const session = await requireChurchPermission("church:settings", churchId);

    await assertCanChangeHolder(session, id, churchId);

    const profile = await prisma.pastoralProfile.findUnique({
      where: { id },
      select: { name: true },
    });

    const hasEntries = await prisma.agendaEntry.count({ where: { recipientId: id } });
    if (hasEntries > 0) {
      throw new ApiError(400, "Impossible de supprimer un profil qui a des entrées agenda. Supprimez d'abord les entrées.");
    }

    await prisma.pastoralProfile.delete({ where: { id } });

    await logAudit({
      userId: session.user.id,
      churchId,
      action: "DELETE",
      entityType: "PastoralProfile",
      entityId: id,
      details: { name: profile?.name },
    });

    return successResponse({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
