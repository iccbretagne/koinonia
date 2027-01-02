/**
 * Listes de l'écran des demandes comptables : chaque case du haut est un bouton qui ouvre sa
 * liste, et les listes moins consultées (annulées, archivées, toutes, arriéré) sont des liens sous
 * le tableau. Module pur, partagé par l'écran et ses tests.
 */

export type RequestFilter =
  | "TODO"
  | "TO_PAY"
  | "PIECE"
  | "JUSTIFY"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "ARCHIVED"
  | "ARREARS"
  | "DEPOSIT"
  | "ALL";

export interface FilterableRequest {
  status: string;
  archived?: boolean;
  claimable?: boolean;
  /** Navette : caution versée pas encore rendue par le loueur. */
  depositPending?: boolean;
  pieceRequestedAt?: string | Date | null;
  justification: { status: string; late: boolean } | null;
  payments: { releasedAt: string | Date | null }[];
}

export const REQUEST_FILTERS: readonly RequestFilter[] = [
  "TODO", "TO_PAY", "PIECE", "JUSTIFY", "APPROVED", "REJECTED", "CANCELLED", "ARCHIVED", "ARREARS", "DEPOSIT", "ALL",
];

export function isRequestFilter(value: string): value is RequestFilter {
  return (REQUEST_FILTERS as readonly string[]).includes(value);
}

/**
 * Une demande entre-t-elle dans la liste ? Les archivées (spec 089) ne sortent que sous
 * « Archivées », sauf l'arriéré, qui reste à réclamer.
 */
export function matchesRequestFilter(r: FilterableRequest, filter: RequestFilter): boolean {
  if (filter === "ARCHIVED") return !!r.archived;
  if (filter === "ARREARS") return !!r.claimable;
  if (filter === "DEPOSIT") return !!r.depositPending;
  if (r.archived) return false;
  switch (filter) {
    case "TODO": return r.status === "SUBMITTED" || r.status === "PROCESSING";
    case "TO_PAY": return r.status !== "CANCELLED" && r.status !== "REJECTED" && r.payments.some((p) => !p.releasedAt);
    case "PIECE": return !!r.pieceRequestedAt;
    case "JUSTIFY": return !!r.justification;
    case "APPROVED": return r.status === "APPROVED";
    case "REJECTED": return r.status === "REJECTED";
    case "CANCELLED": return r.status === "CANCELLED";
    default: return true;
  }
}

/** Nombre de demandes de chaque liste, pour les cases et les liens. */
export function countByFilter(requests: readonly FilterableRequest[]): Record<RequestFilter, number> {
  const counts = Object.fromEntries(REQUEST_FILTERS.map((f) => [f, 0])) as Record<RequestFilter, number>;
  for (const r of requests) {
    for (const f of REQUEST_FILTERS) if (matchesRequestFilter(r, f)) counts[f]++;
  }
  return counts;
}

/** Liste ouverte à l'arrivée : « À traiter » pour la compta, toutes ses demandes sinon. */
export function initialRequestFilter(fromParam: string, canManage: boolean): RequestFilter {
  if (fromParam === "JUSTIFY") return "JUSTIFY";
  return canManage ? "TODO" : "ALL";
}
