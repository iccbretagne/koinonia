"use client";

import Link from "next/link";
import { Alert, EmptyState, buttonClasses } from "@/components/ui";
import type { BudgetComparison, CollectionSummary, LedgerResult, PeriodSummary } from "@/modules/treasury";
import { euro, frDate, monthTitle } from "./format";
import { paths } from "@/lib/paths";

export interface Dashboard {
  month: string;
  accounts: LedgerResult["accounts"];
  total: number;
  period: PeriodSummary;
  previous: PeriodSummary;
  lastYear: PeriodSummary;
  recent: LedgerResult["lines"];
  warnings: LedgerResult["warnings"];
  chequesInHand: { count: number; total: number };
  toClose: string[];
  budget: BudgetComparison[];
  /** Six derniers mois, le mois affiché compris (graphique). */
  months: { month: string; inflows: number; outflows: number }[];
  /** Cinq dernières sorties du mois, la plus récente en tête. */
  recentOutflows: LedgerResult["lines"];
  lastCollection: CollectionSummary | null;
  /** Demandes comptables soumises ou en traitement, toute l'église (lues par la page) ; `null` sans accès à la comptabilité. */
  pending: { count: number; amount: number } | null;
}

const CARD = "flex flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5";
const TITLE = "font-display text-[17px] font-semibold leading-6 text-ink";
const FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

type Tone = "danger" | "warning" | "info";
const TODO_TONES: Record<Tone, { box: string; title: string }> = {
  danger: { box: "bg-danger-soft", title: "text-danger" },
  warning: { box: "bg-warning-soft", title: "text-warning" },
  info: { box: "bg-info-soft", title: "text-info" },
};

const shortMonth = (m: string) => monthTitle(m).split(" ")[0].slice(0, 4).replace(/\.$/, "") + ".";

function signed(n: number) {
  return `${n >= 0 ? "+" : "−"} ${euro(Math.abs(n))}`;
}

function vsPrevious(now: number, before: number) {
  if (now === 0 && before === 0) return "Rien au mois précédent";
  return `${signed(now - before)} par rapport au mois précédent`;
}

/** Barres horizontales d'une liste de montants (collecte, sorties), proportionnelles au plus grand. */
function AmountBars({ rows, tone }: {
  readonly rows: { key: string; date?: string; label: string; amount: number; href?: string }[];
  readonly tone: "success" | "danger";
}) {
  const max = Math.max(...rows.map((r) => r.amount), 0.01);
  return (
    <ul className="flex flex-col gap-3">
      {rows.map((r) => (
        <li key={r.key} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3">
          <span className="w-11 text-[13px] tabular-nums text-ink-subtle">{r.date ? frDate(r.date).slice(0, 5) : ""}</span>
          <span className="flex min-w-0 flex-col gap-1">
            <span className="truncate text-[15px] leading-[22px] text-ink">{r.label}</span>
            <span aria-hidden="true" className={`h-1.5 rounded-full ${tone === "success" ? "bg-success" : "bg-danger"}`} style={{ width: `${Math.max(3, Math.round((r.amount / max) * 100))}%` }} />
          </span>
          <span className={`whitespace-nowrap font-semibold tabular-nums ${tone === "success" ? "text-success" : "text-danger"}`}>
            {tone === "success" ? "+" : "−"} {euro(r.amount)}
          </span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Tableau de bord de la trésorerie, d'après la maquette de la compta (décembre 2026) : quatre
 * chiffres, six mois d'entrées et de sorties, ce qu'il reste à faire, la dernière collecte et les
 * dernières sorties, puis le solde de chaque compte.
 */
export default function DashboardTab({ dashboard: d, canWrite = true }: { readonly dashboard: Dashboard; readonly canWrite?: boolean }) {
  const { pending } = d;
  const afterPending = d.total - (pending?.amount ?? 0);
  const todo: { key: string; href: string; tone: Tone; title: string; text: string }[] = [
    ...(pending && pending.count > 0
      ? [{
          key: "pending",
          href: paths.accounting.requests(),
          tone: (pending.amount > d.total ? "danger" : "warning") as Tone,
          title: "Arbitrer les demandes en attente",
          text: `${euro(pending.amount)} demandés (${pending.count} demande${pending.count > 1 ? "s" : ""}) pour ${euro(d.total)} disponibles.`,
        }]
      : []),
    ...d.warnings.map((w) => ({
      key: `neg-${w.accountId}`,
      href: paths.accounting.tresorerie({ onglet: "registre", compte: w.accountId }),
      tone: "danger" as Tone,
      title: `Régulariser le solde négatif : ${w.accountName}`,
      text: `${euro(w.balance)} au ${frDate(w.date)}.`,
    })),
    ...(d.toClose.length > 0
      ? [{
          key: "close",
          href: paths.accounting.tresorerie({ onglet: "cloture" }),
          tone: "warning" as Tone,
          title: d.toClose.length === 1 ? `Clôturer ${monthTitle(d.toClose[0]).toLowerCase()}` : `Clôturer ${d.toClose.length} mois`,
          text: "Vérifier les soldes, puis clôturer.",
        }]
      : []),
    ...(d.chequesInHand.count > 0
      ? [{
          key: "cheques",
          href: paths.accounting.tresorerie({ onglet: "remise" }),
          tone: "info" as Tone,
          title: `Remettre ${d.chequesInHand.count} chèque${d.chequesInHand.count > 1 ? "s" : ""}`,
          text: `${euro(d.chequesInHand.total)} à déposer au compte commun.`,
        }]
      : []),
    ...d.budget.map((b) => ({
      key: `budget-${b.categoryId}`,
      href: paths.accounting.tresorerie({ onglet: "budget" }),
      tone: (b.overBudget ? "danger" : "warning") as Tone,
      title: b.overBudget ? `${b.name} : budget dépassé` : `${b.name} : ${Math.round((b.yearRatio ?? 0) * 100)} % du budget`,
      text: `${euro(b.yearActual)} réalisés sur ${euro(b.annualBudget)} prévus cette année.`,
    })),
  ];

  const chartMax = Math.max(...d.months.flatMap((m) => [m.inflows, m.outflows]), 0.01);
  const chartLabel = d.months.map((m) => `${monthTitle(m.month)} : ${euro(m.inflows)} d'entrées, ${euro(m.outflows)} de sorties`).join(". ");
  const outTotal = d.recentOutflows.reduce((s, l) => s + l.amount, 0);

  return (
    <div className="flex flex-col gap-4 md:gap-6">
      <p className="text-[15px] leading-[22px] text-ink-muted">{monthTitle(d.month)} · tous comptes</p>

      {/* Quatre chiffres */}
      <section aria-label="Chiffres du mois" className="grid grid-cols-2 gap-2 md:gap-4 lg:grid-cols-4">
        <Link href={paths.accounting.tresorerie({ onglet: "registre" })} className={`flex flex-col gap-1 rounded-card bg-brand p-3 text-on-brand md:p-5 ${FOCUS}`}>
          <span className="text-[14px] leading-5 md:text-[15px]">Disponible</span>
          <span className="text-xl font-bold tabular-nums md:text-[28px] md:leading-9">{euro(d.total)}</span>
          <span className="text-[13px] leading-[18px]">{signed(d.period.inflows - d.period.outflows)} depuis le 1er</span>
        </Link>
        {pending && <Link href={paths.accounting.requests()} className={`flex flex-col gap-1 rounded-card bg-warning-soft p-3 md:p-5 ${FOCUS}`}>
          <span className="text-[14px] font-semibold leading-5 text-warning md:text-[15px]">Après les demandes en attente</span>
          <span className={`text-xl font-bold tabular-nums md:text-[28px] md:leading-9 ${afterPending < 0 ? "text-danger" : "text-ink"}`}>{euro(afterPending)}</span>
          <span className="text-[13px] leading-[18px] text-ink-muted">
            {pending.count > 0 ? `si les ${euro(pending.amount)} demandés sont validés` : "aucune demande en attente"}
          </span>
        </Link>}
        <Link href={paths.accounting.tresorerie({ onglet: "registre" })} className={`flex flex-col gap-1 rounded-card bg-success-soft p-3 md:p-5 ${FOCUS}`}>
          <span className="text-[14px] font-semibold leading-5 text-success md:text-[15px]">Entrées</span>
          <span className="text-xl font-bold tabular-nums text-success md:text-[28px] md:leading-9">{euro(d.period.inflows)}</span>
          <span className="text-[13px] leading-[18px] text-ink-muted">{vsPrevious(d.period.inflows, d.previous.inflows)}</span>
        </Link>
        <Link href={paths.accounting.tresorerie({ onglet: "registre" })} className={`flex flex-col gap-1 rounded-card bg-danger-soft p-3 md:p-5 ${FOCUS}`}>
          <span className="text-[14px] font-semibold leading-5 text-danger md:text-[15px]">Sorties</span>
          <span className="text-xl font-bold tabular-nums text-danger md:text-[28px] md:leading-9">{euro(d.period.outflows)}</span>
          <span className="text-[13px] leading-[18px] text-ink-muted">{vsPrevious(d.period.outflows, d.previous.outflows)}</span>
        </Link>
      </section>

      <div className="flex flex-wrap items-start gap-4 md:gap-6">
        {/* Six mois */}
        <section className={`${CARD} min-w-0 flex-[999_1_520px]`}>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className={TITLE}>Six derniers mois</h2>
            <span className="ml-auto inline-flex items-center gap-1.5 text-[13px] text-ink-muted"><span aria-hidden="true" className="size-2.5 rounded-sm bg-success" />Entrées</span>
            <span className="inline-flex items-center gap-1.5 text-[13px] text-ink-muted"><span aria-hidden="true" className="size-2.5 rounded-sm bg-danger" />Sorties</span>
          </div>
          <div role="img" aria-label={chartLabel} className="grid h-48 grid-cols-6 items-end gap-2 border-b border-line md:h-56 md:gap-4">
            {d.months.map((m) => (
              <div key={m.month} className="flex h-full items-end justify-center gap-1">
                {([["in", m.inflows, "bg-success"], ["out", m.outflows, "bg-danger"]] as const).map(([k, v, bg]) => (
                  <div key={k} className="flex h-full w-full max-w-9 flex-col items-center justify-end gap-1">
                    <span className="hidden text-[11px] font-semibold tabular-nums text-ink-muted lg:block">{Math.round(v).toLocaleString("fr-FR")}</span>
                    <span className={`w-full rounded-t-sm ${bg}`} style={{ height: `${Math.round((v / chartMax) * 85)}%` }} />
                  </div>
                ))}
              </div>
            ))}
          </div>
          <div className="-mt-2 grid grid-cols-6 gap-2 text-center text-[13px] text-ink-muted md:gap-4">
            {d.months.map((m) => (
              <span key={m.month} className={m.month === d.month ? "font-semibold text-ink" : ""}>{shortMonth(m.month)}</span>
            ))}
          </div>
        </section>

        {/* À faire */}
        <section className={`${CARD} flex-[1_1_320px]`}>
          <h2 className={TITLE}>À faire</h2>
          {todo.length === 0 ? (
            <p className="text-[15px] leading-[22px] text-ink-muted">Rien à signaler.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {todo.map((t) => (
                <li key={t.key}>
                  <Link href={t.href} className={`flex flex-col gap-0.5 rounded-control px-4 py-3 transition-opacity duration-120 hover:opacity-90 ${TODO_TONES[t.tone].box} ${FOCUS}`}>
                    <span className={`font-semibold ${TODO_TONES[t.tone].title}`}>{t.title}</span>
                    <span className="text-[15px] leading-[22px] text-ink">{t.text}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {canWrite && (
            <Link href={paths.accounting.tresorerie({ onglet: "collecte" })} className={buttonClasses("primary", "md")}>
              Saisir une collecte
            </Link>
          )}
        </section>
      </div>

      <div className="flex flex-wrap items-start gap-4 md:gap-6">
        <section className={`${CARD} min-w-0 flex-[1_1_420px]`}>
          {d.lastCollection ? (
            <>
              <h2 className={TITLE}>
                Collecte du {frDate(d.lastCollection.date).slice(0, 5)} : <span className="text-success">{euro(d.lastCollection.total)}</span>
              </h2>
              <AmountBars
                tone="success"
                rows={d.lastCollection.lines.map((l) => ({ key: l.name, date: d.lastCollection!.date, label: l.name, amount: l.amount }))}
              />
            </>
          ) : (
            <>
              <h2 className={TITLE}>Dernière collecte</h2>
              <EmptyState size="sm" title="Aucune collecte saisie" />
            </>
          )}
        </section>

        <section className={`${CARD} min-w-0 flex-[1_1_420px]`}>
          <div className="flex items-center gap-2">
            <h2 className={TITLE}>
              Dernières sorties{d.recentOutflows.length > 0 && <> : <span className="text-danger">{euro(outTotal)}</span></>}
            </h2>
            <Link href={paths.accounting.tresorerie({ onglet: "registre" })} className={`${buttonClasses("ghost", "sm")} ml-auto`}>Registre</Link>
          </div>
          {d.recentOutflows.length === 0 ? (
            <EmptyState size="sm" title="Aucune sortie ce mois-ci" />
          ) : (
            <AmountBars tone="danger" rows={d.recentOutflows.map((l) => ({ key: l.id, date: l.date, label: l.label, amount: l.amount }))} />
          )}
        </section>
      </div>

      {/* Solde de chaque compte */}
      {d.accounts.length > 0 && (
        <section aria-labelledby="par-compte" className="flex flex-col gap-3">
          <h2 id="par-compte" className={TITLE}>Par compte</h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-4">
            {d.accounts.map((a) => (
              <Link key={a.id} href={paths.accounting.tresorerie({ onglet: "registre", compte: a.id })} className={`rounded-card border border-line bg-surface p-3 shadow-card transition-colors duration-120 hover:bg-surface-sunken md:p-4 ${FOCUS}`}>
                <p className="truncate text-[14px] leading-5 text-ink-muted">{a.name}</p>
                <p className={`mt-1 text-lg font-semibold tabular-nums ${a.balance < 0 ? "text-danger" : "text-ink"}`}>{euro(a.balance)}</p>
              </Link>
            ))}
          </div>
        </section>
      )}
      {d.accounts.length === 0 && <Alert tone="info">Créez d&apos;abord un compte dans les réglages.</Alert>}
    </div>
  );
}
