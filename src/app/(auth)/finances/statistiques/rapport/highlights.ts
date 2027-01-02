/**
 * Faits marquants du rapport exécutif comptable, rédigés à partir des chiffres de la période et
 * de la période précédente. Pur et testé : aucune donnée nominative, une seule église.
 */

export interface ReportOverview {
  totalRequests: number;
  totalAmount: number;
  releasedAmount: number;
  pendingAmount: number;
  rejectedCount: number;
  approvalRate: number | null;
}

export interface ReportInput {
  overview: ReportOverview;
  previous: ReportOverview;
  byDepartment: { name: string; amount: number; released: number }[];
  byMonth: { month: string; submitted: number; released: number }[];
  overdue: { count: number; amount: number };
  fund: { released: number; justified: number; toJustify: number; returnDue: number; shuttle: number; beforeTracking: number };
}

export const eur = (n: number) =>
  new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

/** Variation en % par rapport à la période précédente ; `null` sans base de comparaison. */
export function variation(current: number, previous: number): number | null {
  if (previous <= 0.004) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function variationLabel(current: number, previous: number): string {
  const v = variation(current, previous);
  if (v === null) return current > 0 ? "nouveau sur la période" : "—";
  if (v === 0) return "stable";
  return `${v > 0 ? "+" : ""}${v} % vs période précédente`;
}

/** Taux de justification : justifié ÷ (versé hors navette et hors période antérieure au suivi). */
export function justificationRate(f: ReportInput["fund"]): number | null {
  const base = f.released - f.shuttle - f.beforeTracking;
  return base > 0.004 ? Math.round((f.justified / base) * 100) : null;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];
const monthName = (key: string) => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

/** Trois à six phrases courtes, dans l'ordre d'importance pour un lecteur pressé. */
export function reportHighlights(r: ReportInput): string[] {
  const out: string[] = [];
  const { overview: o, previous: p } = r;

  if (o.totalRequests === 0) {
    out.push("Aucune demande comptable sur la période.");
  } else {
    const v = variation(o.totalAmount, p.totalAmount);
    const trend = v === null ? "" : v === 0 ? ", stable par rapport à la période précédente" : `, ${v > 0 ? "en hausse" : "en baisse"} de ${Math.abs(v)} % par rapport à la période précédente`;
    out.push(`${eur(o.totalAmount)} demandés en ${o.totalRequests} demande${o.totalRequests > 1 ? "s" : ""}${trend}.`);
    out.push(`${eur(o.releasedAmount)} versés sur la période${o.totalAmount > 0 ? `, soit ${Math.round((o.releasedAmount / o.totalAmount) * 100)} % du montant demandé` : ""}.`);
  }

  const top = r.byDepartment.filter((d) => d.amount > 0)[0];
  if (top && o.totalAmount > 0) {
    out.push(`Premier poste : ${top.name}, avec ${eur(top.amount)} demandés (${Math.round((top.amount / o.totalAmount) * 100)} % du total).`);
  }

  const peak = r.byMonth.reduce<ReportInput["byMonth"][number] | null>((best, m) => (m.released > (best?.released ?? 0) ? m : best), null);
  if (peak && r.byMonth.length > 1) out.push(`Mois le plus chargé en versements : ${monthName(peak.month)} (${eur(peak.released)}).`);

  if (o.pendingAmount > 0) out.push(`${eur(o.pendingAmount)} encore en attente de décision.`);

  const attention: string[] = [];
  if (r.overdue.count > 0) attention.push(`${r.overdue.count} paiement${r.overdue.count > 1 ? "s" : ""} en retard (${eur(r.overdue.amount)})`);
  if (r.fund.toJustify > 0) attention.push(`${eur(r.fund.toJustify)} versés restent à justifier`);
  if (r.fund.returnDue > 0) attention.push(`${eur(r.fund.returnDue)} de reliquats à rendre`);
  if (attention.length) out.push(`À suivre : ${attention.join(" ; ")}.`);

  return out;
}
