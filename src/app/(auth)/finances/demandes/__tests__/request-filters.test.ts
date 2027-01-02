import { describe, it, expect } from "vitest";
import { countByFilter, initialRequestFilter, matchesRequestFilter, type FilterableRequest } from "../request-filters";

const base: FilterableRequest = { status: "SUBMITTED", justification: null, payments: [] };
const r = (over: Partial<FilterableRequest>): FilterableRequest => ({ ...base, ...over });

describe("listes des demandes comptables (cases = boutons)", () => {
  it("« À traiter » réunit les demandes soumises et en traitement", () => {
    expect(matchesRequestFilter(r({ status: "SUBMITTED" }), "TODO")).toBe(true);
    expect(matchesRequestFilter(r({ status: "PROCESSING" }), "TODO")).toBe(true);
    expect(matchesRequestFilter(r({ status: "APPROVED" }), "TODO")).toBe(false);
  });

  it("« À verser » : une tranche non remise, hors demandes rejetées ou annulées", () => {
    const pay = [{ releasedAt: null }];
    expect(matchesRequestFilter(r({ status: "APPROVED", payments: pay }), "TO_PAY")).toBe(true);
    expect(matchesRequestFilter(r({ status: "APPROVED", payments: [{ releasedAt: "2026-12-01" }] }), "TO_PAY")).toBe(false);
    expect(matchesRequestFilter(r({ status: "CANCELLED", payments: pay }), "TO_PAY")).toBe(false);
  });

  it("une archivée ne sort que sous « Archivées », sauf l'arriéré", () => {
    const archived = r({ status: "APPROVED", archived: true, claimable: true });
    expect(matchesRequestFilter(archived, "APPROVED")).toBe(false);
    expect(matchesRequestFilter(archived, "ALL")).toBe(false);
    expect(matchesRequestFilter(archived, "ARCHIVED")).toBe(true);
    expect(matchesRequestFilter(archived, "ARREARS")).toBe(true);
  });

  it("compte chaque liste, une demande pouvant entrer dans plusieurs", () => {
    const counts = countByFilter([
      r({ status: "SUBMITTED", pieceRequestedAt: "2026-12-20" }),
      r({ status: "APPROVED", justification: { status: "AWAITING", late: true } }),
      r({ status: "REJECTED" }),
    ]);
    expect(counts).toMatchObject({ TODO: 1, PIECE: 1, JUSTIFY: 1, APPROVED: 1, REJECTED: 1, ALL: 3, ARCHIVED: 0 });
  });

  it("s'ouvre sur « À traiter » pour la compta, sur toutes ses demandes sinon, et respecte ?filtre=justifier", () => {
    expect(initialRequestFilter("", true)).toBe("TODO");
    expect(initialRequestFilter("", false)).toBe("ALL");
    expect(initialRequestFilter("JUSTIFY", true)).toBe("JUSTIFY");
  });
});
