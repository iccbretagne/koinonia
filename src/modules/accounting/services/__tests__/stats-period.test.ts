import { describe, it, expect } from "vitest";
import {
  periodLabel,
  periodSelectionError,
  previousSelection,
  resolvePeriodRange,
  selectionQuery,
  trendWindow,
} from "../stats-period";

const now = new Date(2027, 0, 2, 13, 0, 0); // samedi 2 janvier 2027

describe("période des statistiques comptables", () => {
  it("période en cours jusqu'à aujourd'hui, période passée jusqu'à sa fin", () => {
    expect(resolvePeriodRange({ period: "month" }, now)).toEqual({ from: new Date(2027, 0, 1), to: new Date(2027, 0, 2, 23, 59, 59, 999) });
    expect(resolvePeriodRange({ period: "month", offset: -1 }, now)).toEqual({ from: new Date(2026, 11, 1), to: new Date(2026, 11, 31, 23, 59, 59, 999) });
    expect(resolvePeriodRange({ period: "quarter", offset: -1 }, now)).toEqual({ from: new Date(2026, 9, 1), to: new Date(2026, 11, 31, 23, 59, 59, 999) });
    expect(resolvePeriodRange({ period: "quarter", offset: -5 }, now).from).toEqual(new Date(2025, 9, 1));
    expect(resolvePeriodRange({ period: "year", offset: -2 }, now)).toEqual({ from: new Date(2025, 0, 1), to: new Date(2025, 11, 31, 23, 59, 59, 999) });
    expect(resolvePeriodRange({ period: "custom", from: "2026-03-05", to: "2026-04-12" }, now)).toEqual({
      from: new Date(2026, 2, 5),
      to: new Date(2026, 3, 12, 23, 59, 59, 999),
    });
  });

  it("refuse le futur, les dates invalides et les périodes trop longues", () => {
    expect(periodSelectionError({ period: "month", offset: -3 }, now)).toBeNull();
    expect(periodSelectionError({ period: "month", offset: 1 }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "month", offset: -121 }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "month", offset: 0.5 }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "week" as never }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "custom", from: "2026-02-30", to: "2026-03-01" }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "custom", from: "2026-03-02", to: "2026-03-01" }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "custom", from: "2027-02-01", to: "2027-03-01" }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "custom", from: "2020-01-01", to: "2026-01-01" }, now)).not.toBeNull();
    expect(periodSelectionError({ period: "custom", from: "2026-01-01", to: "2026-12-31" }, now)).toBeNull();
  });

  it("période précédente de même nature ou de même durée", () => {
    expect(previousSelection({ period: "quarter", offset: -1 })).toEqual({ period: "quarter", offset: -2 });
    expect(previousSelection({ period: "custom", from: "2026-03-11", to: "2026-03-20" })).toEqual({ period: "custom", from: "2026-03-01", to: "2026-03-10" });
  });

  it("libellés et paramètres d'adresse", () => {
    const sel = { period: "month" as const, offset: -1 };
    expect(periodLabel(sel, resolvePeriodRange(sel, now))).toBe("Décembre 2026");
    expect(periodLabel({ period: "quarter", offset: -1 }, resolvePeriodRange({ period: "quarter", offset: -1 }, now))).toBe("T4 2026");
    expect(periodLabel({ period: "year" }, resolvePeriodRange({ period: "year" }, now))).toBe("2027");
    expect(selectionQuery({ period: "year", offset: 0 })).toEqual({ period: "year", offset: undefined });
    expect(selectionQuery({ period: "custom", from: "2026-01-01", to: "2026-02-01" })).toEqual({ period: "custom", from: "2026-01-01", to: "2026-02-01" });
  });

  it("tendance : 6 mois au moins, 24 au plus, jusqu'au mois de fin", () => {
    expect(trendWindow(resolvePeriodRange({ period: "month" }, now))).toEqual({ since: new Date(2026, 7, 1), months: 6 });
    expect(trendWindow(resolvePeriodRange({ period: "year", offset: -1 }, now))).toEqual({ since: new Date(2026, 0, 1), months: 12 });
    expect(trendWindow(resolvePeriodRange({ period: "custom", from: "2022-01-01", to: "2026-12-31" }, now))).toEqual({ since: new Date(2025, 0, 1), months: 24 });
  });
});
