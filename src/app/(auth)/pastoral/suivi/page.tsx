import Link from "next/link";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import {
  getCareAccess,
  listAppointmentRequests,
  resolveRequestReaderAccess,
  projectRequest,
  getCareSettings,
  isUnassignedDue,
  isUnscheduledDue,
  careQueueCounts,
} from "@/modules/care";
import CareTabs from "./CareTabs";
import PublicFormBanner from "@/components/PublicFormBanner";
import { BarChart3, Settings } from "lucide-react";
import { Alert, PageHeader, buttonClasses } from "@/components/ui";
import { paths } from "@/lib/paths";

/**
 * Espace « Suivi pastoral » (spec 052) — deux onglets : Rendez-vous (ex-`/agenda/requests`,
 * qualification) et Nouveaux convertis (suivis MSDP). Un accompagnant sans `care:qualify`/
 * `care:view` n'y voit que ses propres demandes/suivis en charge.
 */
export default async function CarePage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const access = await getCareAccess(session, churchId);
  if (!access.canOverview && access.ownProfileIds.length === 0) {
    return (
      <div className="mx-auto max-w-2xl py-12 text-center text-ink-muted">
        <p className="text-lg">Aucun accès à l&apos;espace suivi pastoral.</p>
      </div>
    );
  }

  const [allRequests, church, queue] = await Promise.all([
    listAppointmentRequests(churchId, ["PENDING", "VALIDATED", "SCHEDULED", "CLOSED", "REJECTED"]),
    prisma.church.findUnique({ where: { id: churchId }, select: { slug: true } }),
    // Pastilles des onglets : même compte que la carte « À traiter » de l'Accueil (spec 092).
    careQueueCounts(access, churchId),
  ]);

  const requests = access.canOverview
    ? allRequests
    : allRequests.filter(
        (r) =>
          (r.assignedTo && access.ownProfileIds.includes(r.assignedTo.id)) ||
          r.assignedMemberId === access.userId
      );

  const projectedRequests = requests.map((r) =>
    projectRequest(
      r,
      resolveRequestReaderAccess({
        canQualify: access.canQualify,
        currentUserId: access.userId,
        assignedToUserId: r.assignedTo?.userId ?? null,
        assignedMemberId: r.assignedMemberId,
      })
    )
  );

  const delays = await getCareSettings(churchId);
  const now = new Date();
  const unassignedCount = requests.filter(
    (r) => access.canQualify && isUnassignedDue(r, delays, now)
  ).length;
  const unscheduledCount = requests.filter((r) => {
    const isOwn = (r.assignedTo && access.ownProfileIds.includes(r.assignedTo.id)) || r.assignedMemberId === access.userId;
    return (access.canQualify || isOwn) && isUnscheduledDue(r, delays, now);
  }).length;
  const relances = [
    unassignedCount > 0 && `${unassignedCount} demande${unassignedCount > 1 ? "s" : ""} de RDV non confiée${unassignedCount > 1 ? "s" : ""}`,
    unscheduledCount > 0 && `${unscheduledCount} RDV sans date fixée`,
  ].filter(Boolean);

  return (
    <div className="max-w-4xl mx-auto">
      <PageHeader
        className="mb-4"
        title="Soins pastoraux"
        description="Demandes de rendez-vous pastoral."
        actions={
          (access.canOverview || access.canQualify) && (
            <>
              {access.canOverview && (
                <Link href={paths.care.stats()} className={buttonClasses("ghost", "sm")}>
                  <BarChart3 aria-hidden="true" className="size-4" strokeWidth={1.75} />
                  Statistiques
                </Link>
              )}
              {access.canQualify && (
                <Link href={paths.care.parametres()} className={buttonClasses("ghost", "sm")}>
                  <Settings aria-hidden="true" className="size-4" strokeWidth={1.75} />
                  Paramètres
                </Link>
              )}
            </>
          )
        }
      />
      {church?.slug && (
        <div className="mb-4">
          <PublicFormBanner
            path={`/agenda-public/${church.slug}`}
            label="Lien public — demande de rendez-vous pastoral"
          />
        </div>
      )}
      {relances.length > 0 && (
        <Alert tone="warning" title="À relancer" className="mb-4">
          {relances.join(" · ")}
        </Alert>
      )}
      <CareTabs
        churchId={churchId}
        canQualify={access.canQualify}
        counts={queue ?? { requests: 0, followUps: 0 }}
        requests={projectedRequests}
      />
    </div>
  );
}
