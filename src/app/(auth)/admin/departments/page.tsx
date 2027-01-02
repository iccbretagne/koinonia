import { requireChurchPermission, getCurrentChurchId, requireAuth } from "@/lib/auth";
import { managedMinistryIds } from "@/lib/ministry-management";
import { prisma } from "@/lib/prisma";
import DepartmentsClient from "./DepartmentsClient";
import { PageHeader } from "@/components/ui";

export default async function DepartmentsPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="text-ink-muted">Aucune église sélectionnée.</p>;
  await requireChurchPermission("departments:manage", churchId);

  const isSuperAdmin = session.user.isSuperAdmin;

  // Ministre : ses ministères. Admin ou Super Admin, même aussi Ministre : toute l'église.
  const ownMinistryIds = managedMinistryIds(session, churchId);

  const departmentWhere = ownMinistryIds ? { ministryId: { in: ownMinistryIds } } : { ministry: { churchId } };

  const departments = await prisma.department.findMany({
    where: departmentWhere,
    include: {
      ministry: { select: { id: true, name: true, churchId: true } },
      _count: { select: { memberDepts: true } },
    },
    orderBy: [{ ministry: { name: "asc" } }, { name: "asc" }],
  });

  const ministryWhere = ownMinistryIds ? { id: { in: ownMinistryIds } } : { churchId };

  const ministries = await prisma.ministry.findMany({
    where: ministryWhere,
    include: { church: { select: { id: true, name: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Départements" />
      <DepartmentsClient
        initialDepartments={departments}
        ministries={ministries.map((m) => ({
          id: m.id,
          name: m.name,
          churchName: m.church.name,
        }))}
        isSuperAdmin={isSuperAdmin}
      />
    </div>
  );
}
