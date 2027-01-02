"use client";

import { useState, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, FileText } from "lucide-react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import { Button, Input } from "@/components/ui";
import FundTrackingSection, { type FundTrackingData } from "./FundTrackingSection";
import { paths } from "@/lib/paths";
import {
  MIN_OFFSET,
  periodLabel,
  periodSelectionError,
  selectionQuery,
  toDay,
  type Period,
  type PeriodSelection,
} from "@/modules/accounting/schemas";

const MONTH_NAMES = ["Jan", "Fév", "Mar", "Avr", "Mai", "Jun", "Jul", "Aoû", "Sep", "Oct", "Nov", "Déc"];

const STATUS_LABELS: Record<string, string> = {
  SUBMITTED: "Soumise",
  PROCESSING: "En cours",
  APPROVED: "Validée",
  REJECTED: "Rejetée",
  CANCELLED: "Annulée",
};
const STATUS_COLORS: Record<string, string> = {
  SUBMITTED: "bg-warning",
  PROCESSING: "bg-info",
  APPROVED: "bg-success",
  REJECTED: "bg-danger",
  CANCELLED: "bg-control-line",
};

interface Overview {
  totalRequests: number;
  totalAmount: number;
  approvedAmount: number;
  releasedAmount: number;
  pendingAmount: number;
  rejectedCount: number;
  cancelledCount: number;
  approvalRate: number | null;
}

interface StatsData {
  period: Period;
  selection?: PeriodSelection;
  dateRange: { from: string; to: string };
  overview: Overview;
  byStatus: { status: string; count: number; amount: number }[];
  byType: { type: string; count: number; amount: number }[];
  byDepartment: { name: string; count: number; amount: number; released: number }[];
  byMonth: { month: string; submitted: number; released: number }[];
  overduePayments: { id: string; requestId: string; requestLabel: string; amount: number; scheduledDate: string }[];
  /** Navette par nature (décision du 2 janvier 2027). */
  shuttleByNature?: { nature: string; label: string; count: number; amount: number; importedAmount: number; liters: number; km: number }[];
  fundTracking?: FundTrackingData;
}

function fmt(amount: number) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(amount);
}

function kpiValueClass(accent?: boolean, warning?: boolean): string {
  if (accent) return "text-brand-text";
  if (warning) return "text-warning";
  return "text-ink";
}

function KpiCard({
  label,
  value,
  sub,
  accent,
  warning,
}: {
  readonly label: string;
  readonly value: string | number;
  readonly sub?: string;
  readonly accent?: boolean;
  readonly warning?: boolean;
}) {
  return (
    <div>
      <p className="mb-1 text-[13px] font-semibold leading-[18px] text-ink-muted">{label}</p>
      <p className={`text-2xl font-bold tabular-nums ${kpiValueClass(accent, warning)}`}>{value}</p>
      {sub && <p className="mt-1 text-[13px] leading-[18px] text-ink-muted">{sub}</p>}
    </div>
  );
}

function Section({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section>
      <h2 className="mb-4 font-display text-[17px] font-semibold leading-6 text-ink">{title}</h2>
      {children}
    </section>
  );
}

function HBar({ label, value, max, sub }: { readonly label: string; readonly value: number; readonly max: number; readonly sub?: string }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="flex items-center gap-3">
      <span className="w-28 shrink-0 truncate text-[13px] leading-[18px] text-ink-muted" title={label}>{label}</span>
      <div className="flex-1 bg-line rounded-full h-2">
        <div className="bg-brand rounded-full h-2 transition-all" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-20 shrink-0 text-right text-[13px] font-semibold tabular-nums leading-[18px] text-ink">{sub ?? fmt(value)}</span>
    </div>
  );
}

export default function AccountingStats({
  initialData,
  churchId,
}: {
  readonly initialData: StatsData;
  readonly churchId: string;
}) {
  const router = useRouter();
  const [data, setData] = useState<StatsData>(initialData);
  const [selection, setSelection] = useState<PeriodSelection>(initialData.selection ?? { period: initialData.period });
  const [customFrom, setCustomFrom] = useState(selection.from ?? toDay(new Date(initialData.dateRange.from)));
  const [customTo, setCustomTo] = useState(selection.to ?? toDay(new Date(initialData.dateRange.to)));
  const [customError, setCustomError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [now] = useState(Date.now);

  const fetchStats = useCallback(
    async (sel: PeriodSelection) => {
      setLoading(true);
      try {
        const query = new URLSearchParams({ churchId });
        for (const [k, v] of Object.entries(selectionQuery(sel))) if (v !== undefined) query.set(k, String(v));
        const res = await fetch(`/api/accounting/stats?${query}`);
        if (res.ok) {
          setData(await res.json());
          // L'adresse garde la période : rechargement, partage et lien du rapport exécutif.
          router.replace(paths.accounting.stats(selectionQuery(sel)), { scroll: false });
        }
      } finally {
        setLoading(false);
      }
    },
    [churchId, router]
  );

  const choose = (sel: PeriodSelection) => {
    setSelection(sel);
    fetchStats(sel).catch(() => undefined);
  };

  const applyCustom = () => {
    const sel: PeriodSelection = { period: "custom", from: customFrom, to: customTo };
    const error = periodSelectionError(sel);
    setCustomError(error);
    if (!error) choose(sel);
  };

  const offset = selection.offset ?? 0;
  const calendar = selection.period !== "custom";

  const { overview, byStatus, byType, byDepartment, byMonth, overduePayments, dateRange } = data;

  const PERIOD_LABELS: Record<Period, string> = {
    month: "Mois",
    quarter: "Trimestre",
    year: "Année",
    custom: "Dates libres",
  };
  const STEP_LABELS: Record<Exclude<Period, "custom">, [string, string]> = {
    month: ["Mois précédent", "Mois suivant"],
    quarter: ["Trimestre précédent", "Trimestre suivant"],
    year: ["Année précédente", "Année suivante"],
  };

  const title = periodLabel(selection, dateRange);
  const dateLabel = `${new Date(dateRange.from).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })} – ${new Date(dateRange.to).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" })}${calendar && offset === 0 ? " (en cours)" : ""}`;

  const pendingCount =
    (byStatus.find((s) => s.status === "SUBMITTED")?.count ?? 0) + (byStatus.find((s) => s.status === "PROCESSING")?.count ?? 0);
  const maxDeptAmount = Math.max(...byDepartment.map((d) => d.amount), 1);

  const chartData = byMonth.map((m) => {
      const [y, mo] = m.month.split("-");
      return {
      label: MONTH_NAMES[Number.parseInt(mo) - 1] + (y !== String(new Date().getFullYear()) ? ` ${y.slice(2)}` : ""),
      submitted: Math.round(m.submitted * 100) / 100,
      released: Math.round(m.released * 100) / 100,
    };
  });

  return (
    <div className={`flex flex-col gap-6 transition-opacity ${loading ? "pointer-events-none opacity-60" : ""}`} aria-busy={loading}>
      {/* Période affichée : nature, pas vers le passé ou dates libres */}
      <section className="flex flex-col gap-4 rounded-card bg-brand p-4 text-on-brand md:p-6" aria-label="Période affichée">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex flex-col gap-1">
            <p className="text-[13px] leading-[18px] opacity-90">Montant soumis · {title}</p>
            <p className="font-display text-4xl font-bold tabular-nums md:text-5xl">{fmt(overview.totalAmount)}</p>
            <p className="text-[13px] leading-[18px] opacity-90">
              {overview.totalRequests} demande{overview.totalRequests > 1 ? "s" : ""} · {dateLabel}
            </p>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Nature de la période">
            {(["month", "quarter", "year", "custom"] as Period[]).map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={selection.period === p}
                onClick={() => (p === "custom" ? setSelection({ ...selection, period: "custom" }) : choose({ period: p, offset: 0 }))}
                className={`min-h-11 rounded-full border px-4 text-[15px] font-semibold transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-on-brand ${
                  selection.period === p ? "border-on-brand bg-on-brand text-brand-text" : "border-on-brand/60 hover:bg-on-brand/10"
                }`}
              >
                {PERIOD_LABELS[p]}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 rounded-control bg-surface p-2 text-ink">
          {calendar ? (
            <>
              <button
                type="button"
                onClick={() => choose({ period: selection.period, offset: offset - 1 })}
                disabled={offset <= MIN_OFFSET}
                aria-label={STEP_LABELS[selection.period as Exclude<Period, "custom">][0]}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-sunken disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden />
              </button>
              <span className="min-w-36 text-center text-[15px] font-semibold" aria-live="polite">{title}</span>
              <button
                type="button"
                onClick={() => choose({ period: selection.period, offset: offset + 1 })}
                disabled={offset >= 0}
                aria-label={STEP_LABELS[selection.period as Exclude<Period, "custom">][1]}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-control hover:bg-surface-sunken disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-focus"
              >
                <ChevronRight className="h-5 w-5" aria-hidden />
              </button>
              {offset < 0 && (
                <Button variant="ghost" onClick={() => choose({ period: selection.period, offset: 0 })}>
                  Revenir à la période en cours
                </Button>
              )}
            </>
          ) : (
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                applyCustom();
              }}
            >
              <label className="flex flex-col gap-1 text-[13px] text-ink-muted">
                Du
                <Input type="date" value={customFrom} max={toDay(new Date())} onChange={(e) => setCustomFrom(e.target.value)} />
              </label>
              <label className="flex flex-col gap-1 text-[13px] text-ink-muted">
                Au
                <Input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} />
              </label>
              <Button type="submit">Afficher</Button>
              {customError && <p className="w-full text-[13px] text-danger" role="alert">{customError}</p>}
            </form>
          )}
          <Link
            href={paths.accounting.statsReport(selectionQuery(data.selection ?? { period: data.period }))}
            className="ml-auto inline-flex min-h-11 items-center gap-2 rounded-control px-3 text-[15px] font-semibold text-brand-text hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus"
          >
            <FileText className="h-4 w-4" aria-hidden />
            Rapport exécutif
          </Link>
        </div>
      </section>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <KpiCard label="Montant versé" value={fmt(overview.releasedAmount)} sub="Paiements confirmés" />
        <KpiCard
          label="En attente"
          value={fmt(overview.pendingAmount)}
          sub={`${pendingCount} demande${pendingCount > 1 ? "s" : ""}`}
          warning={overview.pendingAmount > 0}
        />
        <KpiCard
          label="Taux d'approbation"
          value={overview.approvalRate !== null ? `${overview.approvalRate}%` : "–"}
          sub={`${overview.rejectedCount} rejetée${overview.rejectedCount > 1 ? "s" : ""}`}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Par statut */}
        <Section title="Répartition par statut">
          {byStatus.length === 0 ? (
            <p className="text-[15px] leading-[22px] text-ink-muted">Aucune donnée sur la période</p>
          ) : (
            <div className="space-y-3">
              {byStatus
                .toSorted((a, b) => b.count - a.count)
                .map((s) => (
                  <div key={s.status} className="flex items-center gap-3">
                    <div
                      className={`w-2.5 h-2.5 rounded-full shrink-0 ${STATUS_COLORS[s.status] ?? "bg-control-line"}`}
                    />
                    <span className="w-24 shrink-0 text-[13px] leading-[18px] text-ink-muted">
                      {STATUS_LABELS[s.status] ?? s.status}
                    </span>
                    <div className="flex-1 bg-line rounded-full h-2">
                      <div
                        className={`${STATUS_COLORS[s.status] ?? "bg-control-line"} rounded-full h-2 transition-all`}
                        style={{
                          width: `${Math.round((s.count / overview.totalRequests) * 100)}%`,
                        }}
                      />
                    </div>
                    <span className="w-6 shrink-0 text-right text-[13px] font-semibold tabular-nums leading-[18px] text-ink">
                      {s.count}
                    </span>
                    <span className="w-20 shrink-0 text-right text-[13px] tabular-nums leading-[18px] text-ink-muted">{fmt(s.amount)}</span>
                  </div>
                ))}
            </div>
          )}
        </Section>

        {/* Par type */}
        <Section title="Type de demande">
          {byType.length === 0 ? (
            <p className="text-[15px] leading-[22px] text-ink-muted">Aucune donnée sur la période</p>
          ) : (
            <div className="space-y-4">
              {byType.map((t) => (
                <div key={t.type} className="space-y-1">
                  <div className="flex justify-between gap-2 text-[13px] leading-[18px]">
                    <span className="font-semibold text-ink">
                      {t.type === "EXPENSE_REPORT" ? "Note de frais" : "Avance de budget"}
                    </span>
                    <span className="text-ink-muted">
                      {t.count} demande{t.count > 1 ? "s" : ""} · {fmt(t.amount)}
                    </span>
                  </div>
                  <div className="bg-line rounded-full h-2">
                    <div
                      className={`rounded-full h-2 ${t.type === "EXPENSE_REPORT" ? "bg-brand" : "bg-info"}`}
                      style={{
                        width: `${Math.round((t.count / overview.totalRequests) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </Section>
      </div>

      {data.fundTracking && <FundTrackingSection data={data.fundTracking} />}

      {/* Tendance mensuelle */}
      <Section title="Tendance — montants soumis vs versés (€)">
        {chartData.every((d) => d.submitted === 0 && d.released === 0) ? (
          <p className="text-[15px] leading-[22px] text-ink-muted">Aucune donnée sur ces mois</p>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tick={{ fontSize: 12, fill: "var(--ink-muted)" }} />
              <YAxis tick={{ fontSize: 12, fill: "var(--ink-muted)" }} tickFormatter={(v) => `${v}€`} width={60} />
              <Tooltip
                formatter={(value, name) => [
                  typeof value === "number" ? fmt(value) : value,
                  name === "submitted" ? "Soumis" : "Versé",
                ]}
              />
              <Legend
                formatter={(value) => (value === "submitted" ? "Soumis" : "Versé")}
                wrapperStyle={{ fontSize: 12 }}
              />
              <Bar dataKey="submitted" fill="var(--brand)" radius={[3, 3, 0, 0]} />
              <Bar dataKey="released" fill="var(--info)" radius={[3, 3, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </Section>

      {/* Par département */}
      <Section title="Par département — montant soumis vs versé">
        {byDepartment.length === 0 ? (
          <p className="text-[15px] leading-[22px] text-ink-muted">Aucune donnée sur la période</p>
        ) : (
          <div className="space-y-4">
            {byDepartment.map((d) => (
              <div key={d.name} className="space-y-1.5">
                <div className="flex justify-between gap-2 text-[13px] leading-[18px]">
                  <span className="font-semibold text-ink">{d.name}</span>
                  <span className="text-ink-muted">{d.count} demande{d.count > 1 ? "s" : ""}</span>
                </div>
                <HBar label="Soumis" value={d.amount} max={maxDeptAmount} />
                <HBar label="Versé" value={d.released} max={maxDeptAmount} />
              </div>
            ))}
          </div>
        )}
      </Section>

      {/* Navette par nature */}
      {(data.shuttleByNature?.length ?? 0) > 0 && (
        <Section title="Navette par nature">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-[14px] leading-5">
              <thead>
                <tr className="border-b border-line text-left text-[13px] text-ink-muted">
                  <th scope="col" className="py-2 pr-3 font-semibold">Nature</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Demandes</th>
                  <th scope="col" className="py-2 pr-3 text-right font-semibold">Montant</th>
                  <th scope="col" className="py-2 text-right font-semibold">Litres / km</th>
                </tr>
              </thead>
              <tbody>
                {data.shuttleByNature!.map((n) => (
                  <tr key={n.nature} className="border-b border-line last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-semibold text-ink">{n.label}</th>
                    <td className="py-2 pr-3 text-right tabular-nums text-ink-muted">{n.count}</td>
                    <td className="py-2 pr-3 text-right tabular-nums text-ink">{fmt(n.amount)}</td>
                    <td className="py-2 text-right tabular-nums text-ink-muted">
                      {[n.liters > 0 ? `${n.liters.toLocaleString("fr-FR")} L` : "", n.km > 0 ? `${n.km.toLocaleString("fr-FR")} km` : ""].filter(Boolean).join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {data.shuttleByNature!.some((n) => n.importedAmount > 0) && (
            <p className="mt-2 text-[13px] leading-[18px] text-ink-muted">
              Comprend l&apos;historique repris de l&apos;ancien registre de la navette, qui reste hors des autres totaux.
            </p>
          )}
        </Section>
      )}

      {/* Paiements en retard */}
      {overduePayments.length > 0 && (
        <Section title={`Paiements en retard (${overduePayments.length})`}>
          <ul className="flex flex-col">
            {overduePayments.map((p) => {
              const daysLate = Math.floor(
                (now - new Date(p.scheduledDate).getTime()) / 86_400_000
              );
              return (
                <li key={p.id} className="border-b border-line last:border-0">
                  <Link
                    href={paths.accounting.request(p.requestId)}
                    className="flex min-h-11 items-center justify-between gap-3 rounded-control px-2 py-2 transition-colors duration-120 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-[15px] font-semibold leading-[22px] text-ink">{p.requestLabel}</p>
                      <p className="text-[13px] leading-[18px] text-danger">
                        Prévu le {new Date(p.scheduledDate).toLocaleDateString("fr-FR")} · {daysLate} jour{daysLate > 1 ? "s" : ""} de retard
                      </p>
                    </div>
                    <span className="shrink-0 text-[15px] font-semibold tabular-nums text-ink">{fmt(p.amount)}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </Section>
      )}
    </div>
  );
}
