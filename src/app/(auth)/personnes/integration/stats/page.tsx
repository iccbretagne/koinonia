import { forbidden } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import Link from "next/link";
import { draftFunnel, FORM_STEP_LABELS, journeyStats, requireIntegrationAccess } from "@/modules/integration";
import JourneyStats from "./JourneyStats";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import { buttonClasses } from "@/components/ui";
import { prisma } from "@/lib/prisma";
import StatsView from "./StatsView";

export default async function IntegrationStatsPage() {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const { scope } = await requireIntegrationAccess(churchId);
  if (scope.scoped) {
    forbidden();
  }

  const scopeFilter = {};

  // Piste Intégration seulement (spec 100) : un nouveau converti déjà connu n'y entre pas.
  const baseWhere = { churchId, archivedAt: null as null, integrationTrack: true, ...scopeFilter };

  // ── Totaux par statut ─────────────────────────────────────────────────────
  const byStatus = await prisma.familyIntegrationRequest.groupBy({
    by: ["status"],
    where: baseWhere,
    _count: true,
  });

  const statusMap = Object.fromEntries(byStatus.map((r) => [r.status, r._count]));
  const total = byStatus.reduce((s, r) => s + r._count, 0);
  const integrated = statusMap["INTEGRATED"] ?? 0;
  const abandoned = statusMap["ABANDONED"] ?? 0;
  const accompanied = statusMap["ACCOMPANIED"] ?? 0; // accompagnements sans famille terminés (spec 094) : comptés à part
  const pending = total - integrated - abandoned - accompanied;
  // Taux de conversion famille : exclut les intentions sans famille (DISCOVER/ACCOMPANY, spec 094).
  const familyWhere = {
    ...baseWhere,
    OR: [{ intention: null }, { intention: { notIn: ["DISCOVER", "ACCOMPANY"] as ("DISCOVER" | "ACCOMPANY")[] } }],
  };
  const [familyTotal, familyIntegrated] = await Promise.all([
    prisma.familyIntegrationRequest.count({ where: familyWhere }),
    prisma.familyIntegrationRequest.count({ where: { ...familyWhere, status: "INTEGRATED" } }),
  ]);
  const conversionRate = familyTotal > 0 ? Math.round((familyIntegrated / familyTotal) * 100) : null;

  // ── Délai moyen jusqu'à intégration ──────────────────────────────────────
  const completedRequests = await prisma.familyIntegrationRequest.findMany({
    where: { ...baseWhere, status: "INTEGRATED", integratedAt: { not: null } },
    select: { submittedAt: true, integratedAt: true },
  });
  const avgDaysToIntegration =
    completedRequests.length > 0
      ? Math.round(
          completedRequests.reduce((sum, r) => {
            const days = (r.integratedAt!.getTime() - r.submittedAt.getTime()) / 86_400_000;
            return sum + days;
          }, 0) / completedRequests.length
        )
      : null;

  // ── Par famille affectée ──────────────────────────────────────────────────
  const byFamilyRaw = await prisma.familyIntegrationRequest.groupBy({
    by: ["assignedFamilyId", "assignedFamilyName"],
    where: { ...baseWhere, assignedFamilyId: { not: null } },
    _count: true,
    orderBy: { _count: { assignedFamilyId: "desc" } },
    take: 10,
  });
  const byFamily = byFamilyRaw.map((r) => ({
    familyId: r.assignedFamilyId,
    familyName: r.assignedFamilyName ?? "–",
    count: r._count,
  }));

  // ── Par tranche d'âge ────────────────────────────────────────────────────
  const byAgeRange = await prisma.familyIntegrationRequest.groupBy({
    by: ["ageRange"],
    where: baseWhere,
    _count: true,
  });

  // ── Par statut église ────────────────────────────────────────────────────
  // ── Abandons par motif (spec 051) ─────────────────────────────────────────
  const byAbandonReason = await prisma.familyIntegrationRequest.groupBy({
    by: ["abandonReasonCode"],
    where: { ...baseWhere, status: "ABANDONED" },
    _count: true,
  });

  const byChurchStatus = await prisma.familyIntegrationRequest.groupBy({
    by: ["churchStatus"],
    where: baseWhere,
    _count: true,
  });

  // ── Tendance mensuelle (12 derniers mois) ────────────────────────────────
  const since = new Date();
  since.setMonth(since.getMonth() - 11);
  since.setDate(1);
  since.setHours(0, 0, 0, 0);

  const recentRequests = await prisma.familyIntegrationRequest.findMany({
    where: { ...baseWhere, submittedAt: { gte: since } },
    select: { submittedAt: true },
  });

  const monthCounts: Record<string, number> = {};
  for (let i = 0; i < 12; i++) {
    const d = new Date(since);
    d.setMonth(d.getMonth() + i);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    monthCounts[key] = 0;
  }
  for (const r of recentRequests) {
    const key = `${r.submittedAt.getFullYear()}-${String(r.submittedAt.getMonth() + 1).padStart(2, "0")}`;
    if (key in monthCounts) monthCounts[key]++;
  }
  const byMonth = Object.entries(monthCounts)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, count]) => ({ month, count }));

  // ── Soins pastoraux ───────────────────────────────────────────────────────
  const pastoralCare = await prisma.familyIntegrationRequest.count({
    where: { ...baseWhere, pastoralCareRequested: true },
  });

  // Les statistiques MSDP appartiennent à `care` depuis la spec 052 (ADR-0015) — retirées
  // d'ici, reprises dans `/care/stats` au lot 3.

  // ── Où le formulaire s'arrête (spec 100) : brouillons non envoyés par étape, sans nom ──
  const funnel = await draftFunnel(churchId, since, new Date());
  const funnelMax = Math.max(1, ...funnel.stoppedAt);

  // ── Suivi des arrivants (spec 102) : jalons paramétrés, sans nom ──
  const journey = await journeyStats(churchId);

  return (
    <div>
      <PageHeader
        className="mb-6"
        title="Statistiques d'intégration"
        description="Vue d'ensemble des demandes et de leur progression."
      />
      <StatsView
        total={total}
        pending={pending}
        integrated={integrated}
        abandoned={abandoned}
        accompanied={accompanied}
        conversionRate={conversionRate}
        avgDaysToIntegration={avgDaysToIntegration}
        byStatus={byStatus.map((r) => ({ status: r.status, count: r._count }))}
        byFamily={byFamily}
        byAgeRange={byAgeRange.map((r) => ({ ageRange: r.ageRange, count: r._count }))}
        byChurchStatus={byChurchStatus.map((r) => ({ churchStatus: r.churchStatus, count: r._count }))}
        byAbandonReason={byAbandonReason.map((r) => ({ reason: r.abandonReasonCode, count: r._count }))}
        byMonth={byMonth}
        pastoralCare={pastoralCare}
      />
      <JourneyStats {...journey} />
      <section className="mt-8 rounded-card border border-line bg-surface p-4 shadow-card md:p-5" aria-labelledby="funnel-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="funnel-title" className="font-display text-[17px] font-semibold text-ink">
            Où le formulaire s&apos;arrête
          </h2>
          <p className="text-sm text-ink-muted">
            12 derniers mois · {funnel.started} commencé{funnel.started > 1 ? "s" : ""}, {funnel.submitted} envoyé{funnel.submitted > 1 ? "s" : ""}
          </p>
        </div>
        <p className="mt-1 text-[13px] text-ink-muted">Formulaires commencés mais jamais envoyés, par étape d&apos;arrêt. Aucune donnée personnelle n&apos;est gardée.</p>
        <ul className="mt-3 flex flex-col gap-2">
          {FORM_STEP_LABELS.map((label, i) => (
            <li key={label} className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm">
              <span className="text-ink">{i + 1}. {label}</span>
              <span className="h-3 rounded-full bg-surface-sunken">
                <span className="block h-3 rounded-full bg-brand" style={{ width: `${(funnel.stoppedAt[i] / funnelMax) * 100}%` }} />
              </span>
              <span className="w-8 text-right font-semibold tabular-nums text-ink">{funnel.stoppedAt[i]}</span>
            </li>
          ))}
        </ul>
      </section>
      {registry.has("care") && (
        <div className="mt-4">
          <Link href={paths.care.stats()} className={buttonClasses("ghost", "sm")}>
            Statistiques des nouveaux convertis (MSDP)
          </Link>
        </div>
      )}
    </div>
  );
}
