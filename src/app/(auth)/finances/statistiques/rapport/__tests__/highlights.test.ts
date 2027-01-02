import { describe, it, expect } from "vitest";
import { justificationRate, reportHighlights, variationLabel } from "../highlights";

const base = { totalRequests: 0, totalAmount: 0, releasedAmount: 0, pendingAmount: 0, rejectedCount: 0, approvalRate: null };
const fund = { released: 0, justified: 0, toJustify: 0, returnDue: 0, shuttle: 0, beforeTracking: 0 };
const clean = (s: string) => s.replace(/\s/g, " ");

describe("rapport exécutif : faits marquants", () => {
  it("période vide : une phrase, rien d'autre", () => {
    expect(reportHighlights({ overview: base, previous: base, byDepartment: [], byMonth: [], overdue: { count: 0, amount: 0 }, fund })).toEqual([
      "Aucune demande comptable sur la période.",
    ]);
  });

  it("compare à la période précédente et signale ce qui reste à suivre", () => {
    const lines = reportHighlights({
      overview: { ...base, totalRequests: 34, totalAmount: 12480, releasedAmount: 9840, pendingAmount: 1620 },
      previous: { ...base, totalAmount: 10400 },
      byDepartment: [{ name: "Logistique", amount: 4300, released: 4300 }],
      byMonth: [
        { month: "2026-11", submitted: 1, released: 2000 },
        { month: "2026-12", submitted: 1, released: 3000 },
      ],
      overdue: { count: 2, amount: 300 },
      fund: { ...fund, released: 9840, justified: 5000, toJustify: 1200 },
    }).map(clean);
    expect(lines[0]).toBe("12 480 € demandés en 34 demandes, en hausse de 20 % par rapport à la période précédente.");
    expect(lines[1]).toBe("9 840 € versés sur la période, soit 79 % du montant demandé.");
    expect(lines[2]).toBe("Premier poste : Logistique, avec 4 300 € demandés (34 % du total).");
    expect(lines[3]).toBe("Mois le plus chargé en versements : décembre 2026 (3 000 €).");
    expect(lines[4]).toBe("1 620 € encore en attente de décision.");
    expect(lines[5]).toBe("À suivre : 2 paiements en retard (300 €) ; 1 200 € versés restent à justifier.");
  });

  it("variations et taux de justification", () => {
    expect(variationLabel(120, 100)).toBe("+20 % vs période précédente");
    expect(variationLabel(50, 0)).toBe("nouveau sur la période");
    expect(variationLabel(0, 0)).toBe("—");
    expect(justificationRate({ ...fund, released: 1000, shuttle: 200, justified: 400 })).toBe(50);
    expect(justificationRate(fund)).toBeNull();
  });
});
