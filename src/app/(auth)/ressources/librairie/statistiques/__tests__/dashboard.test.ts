// Spec 097, lot 8b : calculs du tableau de bord (données fictives).
import { describe, expect, it } from "vitest";
import {
  applyFilters,
  autoGranularity,
  breakdown,
  buildRows,
  context,
  evolution,
  kpis,
  lowStock,
  matrix,
  matrixCsv,
  restockPulse,
  type DashboardData,
} from "../_dashboard";

const sale = (id: string, day: string, over: Partial<DashboardData["sales"][number]> = {}) => ({
  id,
  day,
  refund: false,
  gender: null,
  age: null,
  star: null,
  moment: null,
  payment: "CASH" as const,
  ...over,
});
const book = (id: string, over: Partial<DashboardData["books"][number]> = {}) => ({
  id,
  title: `Livre ${id}`,
  code: null,
  category: null,
  publisher: null,
  isPack: false,
  active: true,
  price: 1000,
  minStock: 2,
  stock: 10,
  cover: null,
  restock: null,
  soldSinceRestock: 0,
  sold30: 0,
  ...over,
});

// 2 dimanches (01/12 et 08/12 2024), un pack P = A + B, deux origines.
function data(): DashboardData {
  return {
    period: { from: "2024-12-01", to: "2024-12-10" },
    today: "2024-12-10",
    firstSaleDay: "2024-12-01",
    monthly: [{ month: "2024-12", revenue: 6000 }],
    sales: [
      sale("s1", "2024-12-01", { gender: "FEMALE", age: "ADULT", star: true, moment: "1er Culte", payment: "CASH" }),
      sale("s2", "2024-12-01", { gender: "COUPLE", age: "YOUNG_ADULT", star: false, moment: "2e Culte", payment: "CARD" }),
      sale("s3", "2024-12-08", { gender: "FEMALE", moment: "1er Culte", payment: "WERO" }),
      // Avoir de s1 : attributs repris de la vente d'origine.
      sale("r1", "2024-12-08", { gender: "FEMALE", age: "ADULT", star: true, moment: "1er Culte", refund: true }),
    ],
    lines: [
      { s: 0, b: "A", q: 2, r: 2000 },
      { s: 1, b: "P", q: 1, r: 1500 },
      { s: 2, b: "A", q: 1, r: 1000 },
      { s: 2, b: "B", q: 1, r: 1500 },
      { s: 3, b: "A", q: -1, r: -1000 },
    ],
    facts: [
      { s: 0, l: 0, sold: "A", b: "A", o: "o1", q: 1, r: 1000, d: 700 },
      { s: 0, l: 0, sold: "A", b: "A", o: "o2", q: 1, r: 1000, d: 0 },
      { s: 1, l: 1, sold: "P", b: "A", o: "o1", q: 1, r: 750, d: 500 },
      { s: 1, l: 1, sold: "P", b: "B", o: "o1", q: 1, r: 750, d: 500 },
      { s: 2, l: 2, sold: "A", b: "A", o: "o2", q: 1, r: 1000, d: 0 },
      { s: 2, l: 3, sold: "B", b: "B", o: "o1", q: 1, r: 1500, d: 1000 },
      { s: 3, l: 4, sold: "A", b: "A", o: "o2", q: -1, r: -1000, d: 0 },
    ],
    origins: [
      { id: "o1", name: "Dépôt-vente" },
      { id: "o2", name: "Fonds propre" },
    ],
    books: [
      book("A", { category: "Vie chrétienne", publisher: "Éditions X", stock: 1, sold30: 3, restock: { day: "2024-12-01", qty: 5 }, soldSinceRestock: 4 }),
      book("B", { category: "Jeunesse", stock: 8, price: 1500, sold30: 2 }),
      book("P", { isPack: true, stock: 0, price: 1500 }),
    ],
    stock: { units: 9, value: 13000, low: 1 },
    stockSeries: Array.from({ length: 10 }, (_, i) => ({ day: `2024-12-${String(i + 1).padStart(2, "0")}`, units: 9, value: 13000 })),
  };
}

describe("tableau de bord de la librairie", () => {
  it("calcule les indicateurs, avoir déduit, sans compter l'avoir comme ticket", () => {
    const d = data();
    const k = kpis(buildRows(d, false), d);
    expect(k.revenue).toBe(5000);
    expect(k.sales).toBe(3);
    expect(k.due).toBe(2700);
    expect(k.margin).toBe(2300);
    expect(k.qty).toBe(4); // 2 + pack (1) + 1 + 1 − 1
    expect(k.basket).toBeCloseTo(5000 / 3);
  });

  it("éclate les packs dans leurs livres composants", () => {
    const d = data();
    expect(kpis(buildRows(d, true), d).qty).toBe(5);
    const ctx = context(d);
    const byBook = breakdown(buildRows(d, false), "book", ctx);
    expect(byBook.find((b) => b.key === "P")?.qty).toBe(1);
    expect(breakdown(buildRows(d, true), "book", ctx).find((b) => b.key === "P")).toBeUndefined();
  });

  it("croise les filtres (genre et moment) et range dans l'ordre naturel", () => {
    const d = data();
    const ctx = context(d);
    const rows = buildRows(d, false);
    const femmes = applyFilters(rows, { gender: "FEMALE", moment: "1er Culte" }, ctx);
    expect(kpis(femmes, d).revenue).toBe(3500); // 2000 + 2500 − 1000
    expect(breakdown(rows, "gender", ctx).map((s) => s.label)).toEqual(["Femme", "Couple"]);
    expect(breakdown(rows, "age", ctx).map((s) => s.label)).toEqual(["Jeune adulte", "Adulte", "Non renseigné"]);
    expect(breakdown(rows, "weekday", ctx).map((s) => s.label)).toEqual(["Dimanche"]);
    // Un filtre ignoré pour sa propre dimension : le graphique garde ses autres tranches.
    expect(applyFilters(rows, { gender: "FEMALE" }, ctx, "gender")).toHaveLength(rows.length);
  });

  it("construit la matrice croisée et son export", () => {
    const d = data();
    const ctx = context(d);
    const m = matrix(buildRows(d, false), "moment", "origin", "revenue", ctx);
    expect(m.rows.map((r) => r.label)).toEqual(["1er Culte", "2e Culte"]);
    expect(m.cols.map((c) => c.label)).toEqual(["Dépôt-vente", "Fonds propre"]);
    expect(m.cells).toEqual([
      [2500, 1000],
      [1500, 0],
    ]);
    expect(m.total).toBe(5000);
    const csv = matrixCsv(m, "moment", "origin", "revenue");
    expect(csv.startsWith("﻿")).toBe(true);
    expect(csv).toContain("1er Culte;25;10;35");
    const pct = matrix(buildRows(d, false), "moment", "star", "pct", ctx);
    expect(pct.total).toBe(1);
  });

  it("répartit l'évolution par origine, avec tendance et prévision", () => {
    const d = data();
    expect(autoGranularity(d.period.from, d.period.to)).toBe("day");
    expect(autoGranularity("2024-01-01", "2024-03-01")).toBe("week");
    const { buckets, forecast } = evolution(buildRows(d, false), d, "week");
    expect(buckets.map((b) => b.key)).toEqual(["2024-11-25", "2024-12-02", "2024-12-09"]);
    expect(buckets[0].revenue).toBe(3500);
    expect(buckets[0].byOrigin).toEqual({ o1: 2500, o2: 1000 });
    expect(buckets[1].revenue).toBe(1500);
    expect(buckets[2].trend).toBe(Math.round((3500 + 1500 + 0) / 3));
    expect(forecast).not.toBeNull();
    expect(forecast!.revenue).toBeLessThanOrEqual(d.stock.value);
    expect(forecast!.low).toBeLessThanOrEqual(forecast!.revenue);
    expect(forecast!.high).toBeGreaterThanOrEqual(forecast!.revenue);
  });

  it("mesure le pouls des réceptions et l'autonomie du stock faible", () => {
    const d = data();
    const [p] = restockPulse(d);
    expect(p).toMatchObject({ bookId: "A", sold: 4, days: 10, sellThroughPct: 80, velocityPerWeek: 2.8 });
    expect(lowStock(d)).toEqual([{ bookId: "A", title: "Livre A", stock: 1, minStock: 2, sold30: 3, daysLeft: 10 }]);
  });
});
