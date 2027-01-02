/**
 * Période affichée par les statistiques comptables et le rapport exécutif. Module pur, partagé
 * par le serveur (bornes des requêtes) et l'écran (libellés, navigation).
 *
 * - `month`, `quarter`, `year` : période calendaire, décalée de `offset` pas vers le passé
 *   (`offset` = 0 : en cours, -1 : précédente…). La période en cours s'arrête à aujourd'hui.
 * - `custom` : du `from` au `to` inclus (dates `AAAA-MM-JJ`).
 */

export type Period = "month" | "quarter" | "year" | "custom";

export interface PeriodSelection {
  period: Period;
  /** Pas de décalage vers le passé (≤ 0) pour une période calendaire. */
  offset?: number;
  /** Bornes d'une période libre, `AAAA-MM-JJ`. */
  from?: string;
  to?: string;
}

export interface PeriodRange {
  from: Date;
  to: Date;
}

/** Plus ancien décalage accepté (10 ans de mois) et plus longue période libre (5 ans). */
export const MIN_OFFSET = -120;
export const MAX_CUSTOM_DAYS = 5 * 366;

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(value: string | undefined): Date | null {
  if (!value || !DAY_RE.test(value)) return null;
  const [y, m, d] = value.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d ? date : null;
}

const endOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);

/** Message d'erreur d'une sélection invalide, `null` si elle est valide. */
export function periodSelectionError(sel: PeriodSelection, now = new Date()): string | null {
  if (!["month", "quarter", "year", "custom"].includes(sel.period)) return "period invalide";
  if (sel.period !== "custom") {
    const offset = sel.offset ?? 0;
    if (!Number.isInteger(offset) || offset > 0 || offset < MIN_OFFSET) return "offset invalide";
    return null;
  }
  const from = parseDay(sel.from);
  const to = parseDay(sel.to);
  if (!from || !to) return "Dates de début et de fin requises (AAAA-MM-JJ)";
  if (from > to) return "La date de début doit précéder la date de fin";
  if ((to.getTime() - from.getTime()) / 86_400_000 > MAX_CUSTOM_DAYS) return "Période limitée à 5 ans";
  if (from > now) return "La période ne peut pas commencer dans le futur";
  return null;
}

/** Bornes de la période, à l'heure locale du serveur. Suppose une sélection valide. */
export function resolvePeriodRange(sel: PeriodSelection, now = new Date()): PeriodRange {
  if (sel.period === "custom") {
    return { from: parseDay(sel.from)!, to: endOfDay(parseDay(sel.to)!) };
  }
  const offset = sel.offset ?? 0;
  const y = now.getFullYear();
  let from: Date;
  let next: Date;
  if (sel.period === "month") {
    from = new Date(y, now.getMonth() + offset, 1);
    next = new Date(from.getFullYear(), from.getMonth() + 1, 1);
  } else if (sel.period === "quarter") {
    from = new Date(y, Math.floor(now.getMonth() / 3) * 3 + offset * 3, 1);
    next = new Date(from.getFullYear(), from.getMonth() + 3, 1);
  } else {
    from = new Date(y + offset, 0, 1);
    next = new Date(from.getFullYear() + 1, 0, 1);
  }
  const periodEnd = new Date(next.getTime() - 1);
  return { from, to: offset === 0 ? endOfDay(now) : periodEnd };
}

/** Période de même nature juste avant (comparaison du rapport exécutif). */
export function previousSelection(sel: PeriodSelection): PeriodSelection {
  if (sel.period !== "custom") return { period: sel.period, offset: (sel.offset ?? 0) - 1 };
  const from = parseDay(sel.from)!;
  const to = parseDay(sel.to)!;
  const days = Math.round((to.getTime() - from.getTime()) / 86_400_000);
  const prevTo = new Date(from.getFullYear(), from.getMonth(), from.getDate() - 1);
  const prevFrom = new Date(prevTo.getFullYear(), prevTo.getMonth(), prevTo.getDate() - days);
  return { period: "custom", from: toDay(prevFrom), to: toDay(prevTo) };
}

export function toDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

const MONTHS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"];

/** Libellé lisible : « Décembre 2026 », « T4 2026 », « 2026 », « 3 mars – 12 avr. 2026 ». */
export function periodLabel(sel: PeriodSelection, range: { from: Date | string; to: Date | string }): string {
  const from = new Date(range.from);
  const to = new Date(range.to);
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  if (sel.period === "month") return cap(`${MONTHS[from.getMonth()]} ${from.getFullYear()}`);
  if (sel.period === "quarter") return `T${Math.floor(from.getMonth() / 3) + 1} ${from.getFullYear()}`;
  if (sel.period === "year") return String(from.getFullYear());
  const opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" };
  return `${from.toLocaleDateString("fr-FR", opts)} – ${to.toLocaleDateString("fr-FR", opts)}`;
}

/**
 * Fenêtre de la tendance mensuelle : les mois de la période, au moins 6 (les mois d'avant
 * complètent) et au plus 24 (les derniers), jusqu'au mois de fin.
 */
export function trendWindow(range: PeriodRange): { since: Date; months: number } {
  const span = (range.to.getFullYear() - range.from.getFullYear()) * 12 + range.to.getMonth() - range.from.getMonth() + 1;
  const months = Math.min(24, Math.max(6, span));
  return { since: new Date(range.to.getFullYear(), range.to.getMonth() - months + 1, 1), months };
}

/** Sélection lue dans des paramètres d'adresse (`period`, `offset`, `from`, `to`). */
export function selectionFromParams(get: (key: string) => string | null | undefined): PeriodSelection {
  const period = (get("period") ?? "year") as Period;
  const rawOffset = get("offset");
  return {
    period,
    offset: rawOffset === null || rawOffset === undefined || rawOffset === "" ? 0 : Number(rawOffset),
    from: get("from") ?? undefined,
    to: get("to") ?? undefined,
  };
}

/** Paramètres d'adresse d'une sélection (valeurs par défaut omises). */
export function selectionQuery(sel: PeriodSelection): Record<string, string | number | undefined> {
  if (sel.period === "custom") return { period: "custom", from: sel.from, to: sel.to };
  return { period: sel.period, offset: sel.offset ? sel.offset : undefined };
}
