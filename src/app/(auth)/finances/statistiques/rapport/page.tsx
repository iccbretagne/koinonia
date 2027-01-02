import Link from "next/link";
import { forbidden } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { requireAuth } from "@/lib/auth";
import { getFinanceContext } from "@/lib/finance-access";
import { paths } from "@/lib/paths";
import { computeAccountingReport } from "@/modules/accounting";
import { requireAccountingAccess } from "@/modules/accounting/auth";
import { periodLabel, previousSelection, selectionQuery } from "@/modules/accounting/schemas";
import { selectionOf, type SearchParams } from "../period-params";
import { eur, justificationRate, reportHighlights, variationLabel } from "./highlights";
import PrintButton from "./PrintButton";

const MONTHS = ["Janv.", "Févr.", "Mars", "Avr.", "Mai", "Juin", "Juil.", "Août", "Sept.", "Oct.", "Nov.", "Déc."];
const day = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "long", year: "numeric" });
const pct = (part: number, total: number) => (total > 0 ? `${Math.round((part / total) * 100)} %` : "—");

function Kpi({ label, value, sub }: { readonly label: string; readonly value: string; readonly sub: string }) {
  return (
    <div className="rounded-card border border-line p-4 print:break-inside-avoid">
      <p className="text-[13px] font-semibold text-ink-muted">{label}</p>
      <p className="mt-1 font-display text-2xl font-bold tabular-nums text-ink">{value}</p>
      <p className="mt-1 text-[13px] text-ink-muted">{sub}</p>
    </div>
  );
}

function Block({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 print:break-inside-avoid">
      <h2 className="border-b border-line pb-1 font-display text-[17px] font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

/**
 * Rapport exécutif comptable d'une église sur une période (en cours, passée ou libre) : chiffres
 * clés comparés à la période précédente, faits marquants, évolution, départements, suivi de
 * l'argent versé et points d'attention. Même droit que les statistiques ; une seule église.
 */
export default async function AccountingReportPage({ searchParams }: { readonly searchParams?: SearchParams } = {}) {
  const session = await requireAuth();
  const { churchId } = await getFinanceContext(session);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  try {
    await requireAccountingAccess("accounting:stats", churchId);
  } catch {
    forbidden();
  }

  const selection = await selectionOf(searchParams);
  const report = await computeAccountingReport(churchId, selection);
  const { current, previous } = report;
  const o = current.overview;
  const fund = current.fundTracking.totals;
  const overdueAmount = current.overduePayments.reduce((s, p) => s + p.amount, 0);
  const highlights = reportHighlights({
    overview: o,
    previous: previous.overview,
    byDepartment: current.byDepartment,
    byMonth: current.byMonth,
    overdue: { count: current.overduePayments.length, amount: overdueAmount },
    fund,
  });
  const title = periodLabel(selection, current.dateRange);
  const prevTitle = periodLabel(previousSelection(selection), previous.dateRange);
  const maxMonth = Math.max(...current.byMonth.map((m) => Math.max(m.submitted, m.released)), 1);
  const rate = justificationRate(fund);
  const FUND_ROWS = [
    ["Justifié", fund.justified],
    ["Rendu", fund.returned],
    ["À rendre", fund.returnDue],
    ["À justifier", fund.toJustify],
    ["Navette (registre)", fund.shuttle],
    ["Avant le suivi", fund.beforeTracking],
  ] as const;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4">
      <style>{"@media print { @page { size: A4 portrait; margin: 12mm; } }"}</style>
      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <Link
          href={paths.accounting.stats(selectionQuery(selection))}
          className="inline-flex min-h-11 items-center gap-1 rounded-control px-2 text-[15px] font-semibold text-brand-text hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus"
        >
          <ChevronLeft className="size-4" aria-hidden /> Statistiques
        </Link>
        <PrintButton />
      </div>

      <article className="flex flex-col gap-8 rounded-card bg-surface p-5 text-ink md:p-10 print:rounded-none print:p-0">
        <div className="flex flex-col gap-1 border-b-4 border-brand pb-4">
          <p className="text-[13px] font-semibold uppercase tracking-wide text-brand-text">{report.churchName} · Comptabilité</p>
          <h1 className="font-display text-3xl font-bold">Rapport exécutif · {title}</h1>
          <p className="text-[13px] text-ink-muted">
            Du {day(current.dateRange.from)} au {day(current.dateRange.to)} · comparé à {prevTitle} · établi le {day(report.generatedAt)}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Kpi label="Demandé" value={eur(o.totalAmount)} sub={variationLabel(o.totalAmount, previous.overview.totalAmount)} />
          <Kpi label="Versé" value={eur(o.releasedAmount)} sub={variationLabel(o.releasedAmount, previous.overview.releasedAmount)} />
          <Kpi label="En attente" value={eur(o.pendingAmount)} sub={`${o.totalRequests} demande${o.totalRequests > 1 ? "s" : ""} sur la période`} />
          <Kpi
            label="Taux d'approbation"
            value={o.approvalRate === null ? "—" : `${o.approvalRate} %`}
            sub={`${o.rejectedCount} rejetée${o.rejectedCount > 1 ? "s" : ""}`}
          />
        </div>

        <Block title="Faits marquants">
          <ul className="flex list-disc flex-col gap-1.5 pl-5 text-[15px] leading-[22px]">
            {highlights.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Block>

        <Block title="Évolution mensuelle">
          <table className="w-full text-[13px]">
            <thead>
              <tr className="text-left text-ink-muted">
                <th className="py-1 font-semibold">Mois</th>
                <th className="w-1/2 py-1 font-semibold">
                  <span className="sr-only">Barres</span>
                </th>
                <th className="py-1 text-right font-semibold">Demandé</th>
                <th className="py-1 text-right font-semibold">Versé</th>
              </tr>
            </thead>
            <tbody>
              {current.byMonth.map((m) => {
                const [y, mo] = m.month.split("-");
                return (
                  <tr key={m.month} className="border-t border-line">
                    <td className="py-1.5">{MONTHS[Number(mo) - 1]} {y}</td>
                    <td className="py-1.5" aria-hidden>
                      <div className="flex flex-col gap-0.5">
                        <div className="h-1.5 rounded-full bg-brand-soft" style={{ width: `${(m.submitted / maxMonth) * 100}%` }} />
                        <div className="h-1.5 rounded-full bg-brand" style={{ width: `${(m.released / maxMonth) * 100}%` }} />
                      </div>
                    </td>
                    <td className="py-1.5 text-right tabular-nums">{eur(m.submitted)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{eur(m.released)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="text-[12px] text-ink-muted">Barre claire : demandé · barre foncée : versé.</p>
        </Block>

        <Block title="Par département">
          {current.byDepartment.length === 0 ? (
            <p className="text-[15px] text-ink-muted">Aucune demande sur la période.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-ink-muted">
                  <th className="py-1 font-semibold">Département</th>
                  <th className="py-1 text-right font-semibold">Demandes</th>
                  <th className="py-1 text-right font-semibold">Demandé</th>
                  <th className="py-1 text-right font-semibold">Versé</th>
                  <th className="py-1 text-right font-semibold">Part</th>
                </tr>
              </thead>
              <tbody>
                {current.byDepartment.map((d) => (
                  <tr key={d.name} className="border-t border-line">
                    <td className="py-1.5">{d.name}</td>
                    <td className="py-1.5 text-right tabular-nums">{d.count}</td>
                    <td className="py-1.5 text-right tabular-nums">{eur(d.amount)}</td>
                    <td className="py-1.5 text-right font-semibold tabular-nums">{eur(d.released)}</td>
                    <td className="py-1.5 text-right tabular-nums">{pct(d.amount, o.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </Block>

        <Block title="Suivi de l'argent versé">
          <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[13px] md:grid-cols-3">
            {FUND_ROWS.filter(([, v]) => v > 0).map(([label, v]) => (
              <div key={label} className="flex justify-between gap-2 border-b border-line py-1">
                <span className="text-ink-muted">{label}</span>
                <span className="font-semibold tabular-nums">{eur(v)}</span>
              </div>
            ))}
          </div>
          <p className="text-[13px] text-ink-muted">
            {rate === null ? "Pas encore de versement soumis au suivi des justificatifs." : `Taux de justification : ${rate} % du versé soumis au suivi.`}
          </p>
        </Block>

        <Block title="Points d'attention">
          {current.overduePayments.length === 0 ? (
            <p className="text-[15px] text-ink-muted">Aucun paiement en retard à ce jour.</p>
          ) : (
            <table className="w-full text-[13px]">
              <thead>
                <tr className="text-left text-ink-muted">
                  <th className="py-1 font-semibold">Paiement en retard</th>
                  <th className="py-1 font-semibold">Prévu le</th>
                  <th className="py-1 text-right font-semibold">Montant</th>
                </tr>
              </thead>
              <tbody>
                {current.overduePayments.slice(0, 10).map((p) => (
                  <tr key={p.id} className="border-t border-line">
                    <td className="py-1.5">{p.requestLabel}</td>
                    <td className="py-1.5">{new Date(p.scheduledDate).toLocaleDateString("fr-FR")}</td>
                    <td className="py-1.5 text-right tabular-nums">{eur(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {current.overduePayments.length > 10 && (
            <p className="text-[13px] text-ink-muted">Et {current.overduePayments.length - 10} autres, à voir dans les statistiques.</p>
          )}
        </Block>

        <p className="border-t border-line pt-3 text-[12px] text-ink-subtle">
          Établi par Koinonia à partir des demandes comptables de {report.churchName}. Montants en euros ; « versé » = paiements remis.
        </p>
      </article>
    </div>
  );
}
