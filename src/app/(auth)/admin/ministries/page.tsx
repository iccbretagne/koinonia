import { requireChurchPermission, getCurrentChurchId, requireAuth } from "@/lib/auth";
import { managedMinistryIds } from "@/lib/ministry-management";
import { prisma } from "@/lib/prisma";
import MinistriesClient from "./MinistriesClient";
import { PageHeader } from "@/components/ui";

export default async function MinistriesPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="text-ink-muted">Aucune église sélectionnée.</p>;
  await requireChurchPermission("departments:manage", churchId);

  const isSuperAdmin = session.user.isSuperAdmin;
  // Lecture seule pour un Ministre ; jamais pour un Admin ou un Super Admin qui l'est aussi.
  const readOnly = managedMinistryIds(session, churchId) !== null;

  const church = await prisma.church.findUnique({
    where: { id: churchId },
    select: { id: true, name: true },
  });

  const ministries = await prisma.ministry.findMany({
    where: { churchId },
    include: { church: { select: { id: true, name: true } } },
    orderBy: { name: "asc" },
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ministères" />
      <MinistriesClient
        initialMinistries={ministries}
        churches={church ? [{ id: church.id, name: church.name }] : []}
        readOnly={readOnly}
        isSuperAdmin={isSuperAdmin}
      />
    </div>
  );
}
