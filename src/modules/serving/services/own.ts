import type { ServingAssignmentStatus } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { WELCOMED_ASSIGNMENT_STATUSES } from "./state";
import { sheetOf, type ApplicationRecord } from "./applications";
import type { ApplicationSheet } from "./sheet";

/**
 * Vue du STAR sur sa propre fiche (spec 077, D8) : lecture seule, une fois accueilli par au
 * moins un département. Aucune information interne : ni motif, ni département qui a renvoyé, ni
 * notion d'observation « échue ».
 */

export type OwnAssignment = {
  departmentName: string;
  status: Extract<ServingAssignmentStatus, "OBSERVATION" | "CONFIRMED">;
  observationEndsAt: string | null;
};

export type OwnApplicationView = {
  id: string;
  firstName: string;
  lastName: string;
  createdAt: string;
  /** Fiche telle que remplie (version de l'envoi). */
  sheet: ApplicationSheet;
  assignments: OwnAssignment[];
};

type OwnSource = Pick<ApplicationRecord, "id" | "firstName" | "lastName" | "createdAt" | "answers" | "formVersion"> & {
  assignments: { status: ServingAssignmentStatus; observationEndsAt: Date | null; department: { name: string } }[];
};

export function toOwnApplicationView(app: OwnSource): OwnApplicationView | null {
  const welcomed = app.assignments.filter((a) => WELCOMED_ASSIGNMENT_STATUSES.includes(a.status));
  if (welcomed.length === 0) return null;
  return {
    id: app.id,
    firstName: app.firstName,
    lastName: app.lastName,
    createdAt: app.createdAt.toISOString(),
    sheet: sheetOf(app, "app"),
    assignments: welcomed.map((a) => ({
      departmentName: a.department.name,
      status: a.status as OwnAssignment["status"],
      observationEndsAt: a.status === "OBSERVATION" ? (a.observationEndsAt?.toISOString() ?? null) : null,
    })),
  };
}

/** Fiche de l'utilisateur dans l'église (via ses fiches STAR liées), ou `null`. */
export async function getOwnApplication(userId: string, churchId: string): Promise<OwnApplicationView | null> {
  const links = await prisma.memberUserLink.findMany({
    where: { userId, churchId, validatedAt: { not: null } },
    select: { memberId: true },
  });
  if (links.length === 0) return null;
  const apps = await prisma.servingApplication.findMany({
    where: {
      churchId,
      memberId: { in: links.map((l) => l.memberId) },
      assignments: { some: { status: { in: [...WELCOMED_ASSIGNMENT_STATUSES] } } },
    },
    include: {
      assignments: { orderBy: { assignedAt: "asc" }, include: { department: { select: { name: true } } } },
      formVersion: { select: { definition: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 1,
  });
  return apps[0] ? toOwnApplicationView(apps[0]) : null;
}
