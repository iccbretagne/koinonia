import { prisma } from "@/lib/prisma";
import { hasChurchPermission, requireChurchPermission, resolveChurchId } from "@/lib/auth";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { DEPT_FN, isAdminOnlyFunction } from "@/lib/department-functions";
import type { Session } from "next-auth";
import { updateSchema, patchFunctionSchema } from "./contract";

function getMinisterMinistryIds(session: Session, churchId: string): string[] | null {
  const churchRoles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  const isGlobal = session.user.isSuperAdmin || churchRoles.some((r) =>
    ["SUPER_ADMIN", "ADMIN"].includes(r.role)
  );
  if (isGlobal) return null;
  return churchRoles
    .filter((r) => r.role === "MINISTER" && r.ministryId)
    .map((r) => r.ministryId as string);
}

async function checkDepartmentScope(session: Session, departmentId: string, churchId: string) {
  const allowedMinistries = getMinisterMinistryIds(session, churchId);
  if (allowedMinistries === null) return;
  const dept = await prisma.department.findUnique({
    where: { id: departmentId },
    select: { ministryId: true },
  });
  if (!dept || !allowedMinistries.includes(dept.ministryId)) {
    throw new ApiError(403, "Vous ne pouvez modifier que les départements de votre ministère");
  }
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ departmentId: string }> }
) {
  try {
    const { departmentId } = await params;
    const churchId = await resolveChurchId("department", departmentId);
    const session = await requireChurchPermission("departments:manage", churchId);

    const deptCheck = await prisma.department.findUnique({ where: { id: departmentId }, select: { isSystem: true } });
    if (!deptCheck) throw new ApiError(404, "Département introuvable");
    if (deptCheck.isSystem && !session.user.isSuperAdmin) {
      throw new ApiError(403, "Ce département système ne peut pas être modifié");
    }

    await checkDepartmentScope(session, departmentId, churchId);
    const body = await request.json();
    const data = updateSchema.parse(body);

    const allowedMinistries = getMinisterMinistryIds(session, churchId);
    if (allowedMinistries !== null && !allowedMinistries.includes(data.ministryId)) {
      throw new ApiError(403, "Vous ne pouvez déplacer un département que vers votre ministère");
    }

    // Block cross-tenant destination: ministryId must belong to same church
    const targetMinistry = await prisma.ministry.findUnique({
      where: { id: data.ministryId },
      select: { churchId: true },
    });
    if (targetMinistry?.churchId !== churchId) {
      throw new ApiError(403, "Le ministère cible n'appartient pas à la même église");
    }

    const department = await prisma.department.update({
      where: { id: departmentId },
      data,
      include: {
        ministry: { select: { id: true, name: true, churchId: true } },
      },
    });

    await logAudit({ userId: session.user.id, churchId, action: "UPDATE", entityType: "Department", entityId: departmentId, details: data });

    return successResponse(department);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ departmentId: string }> }
) {
  try {
    const { departmentId } = await params;
    const patchChurchId = await resolveChurchId("department", departmentId);
    const patchSession = await requireChurchPermission("events:manage", patchChurchId);
    const body = await request.json();
    const data = patchFunctionSchema.parse(body);
    if (data.function !== null && !Object.hasOwn(DEPT_FN, data.function)) throw new ApiError(400, "Fonction inconnue");

    const dept = await prisma.department.findUnique({
      where: { id: departmentId },
      select: { id: true, isSystem: true, function: true, ministry: { select: { churchId: true } } },
    });
    if (!dept) throw new ApiError(404, "Département introuvable");
    if (dept.isSystem && !patchSession.user.isSuperAdmin) {
      throw new ApiError(403, "Ce département système ne peut pas être modifié");
    }

    if (
      dept.function !== data.function &&
      (isAdminOnlyFunction(dept.function) || isAdminOnlyFunction(data.function)) &&
      !(await hasChurchPermission(patchSession, "access:admins", patchChurchId))
    ) {
      throw new ApiError(403, "Cette fonction ouvre des données sensibles : seul un Admin de l'église peut la donner ou la retirer");
    }

    // Une fonction peut désormais être portée par plusieurs départements (spec 046) : on
    // n'assigne plus la fonction ici en désassignant les autres. Un département ne porte
    // toujours qu'une seule fonction à la fois (contrainte du champ), l'UI empêche d'en
    // assigner une nouvelle à un département qui en porte déjà une autre.
    const updated = await prisma.department.update({
      where: { id: departmentId },
      data: { function: data.function },
      select: { id: true, name: true, function: true },
    });

    await logAudit({ userId: patchSession.user.id, churchId: patchChurchId, action: "UPDATE", entityType: "Department", entityId: departmentId, details: { function: data.function } });

    return successResponse(updated);
  } catch (error) {
    return errorResponse(error);
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ departmentId: string }> }
) {
  try {
    const { departmentId } = await params;
    const delChurchId = await resolveChurchId("department", departmentId);
    const session = await requireChurchPermission("departments:manage", delChurchId);
    await checkDepartmentScope(session, departmentId, delChurchId);

    const department = await prisma.department.findUnique({
      where: { id: departmentId },
      include: { memberDepts: true },
    });

    if (!department) {
      throw new ApiError(404, "Département introuvable");
    }

    if (department.isSystem && !session.user.isSuperAdmin) {
      throw new ApiError(403, "Ce département système ne peut pas être supprimé");
    }

    if (department.memberDepts.length > 0) {
      throw new ApiError(
        400,
        "Impossible de supprimer un département qui contient des STAR"
      );
    }

    await prisma.department.delete({ where: { id: departmentId } });

    await logAudit({ userId: session.user.id, churchId: delChurchId, action: "DELETE", entityType: "Department", entityId: departmentId, details: { name: department.name } });

    return successResponse({ success: true });
  } catch (error) {
    return errorResponse(error);
  }
}
