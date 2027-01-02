import { periodSelectionError, selectionFromParams, type PeriodSelection } from "@/modules/accounting/schemas";

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/** Période demandée par l'adresse (`period`, `offset`, `from`, `to`), année en cours à défaut. */
export async function selectionOf(searchParams: SearchParams | undefined): Promise<PeriodSelection> {
  const params = (await searchParams) ?? {};
  const selection = selectionFromParams((key) => {
    const v = params[key];
    return Array.isArray(v) ? v[0] : v;
  });
  return periodSelectionError(selection) ? { period: "year" } : selection;
}
