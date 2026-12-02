import { describe, it, expect } from "vitest";
import { allocateLine, allocateRefund, InsufficientStock, lineTotalCents, pickOrigins, prorateCents, type OriginStock } from "../services/allocation";

const origin = (originId: string, priority: number, available: number, receipts: [number, number][], fallbackPct = 0): OriginStock => ({
  originId,
  name: originId,
  priority,
  available,
  fallbackPct,
  receipts: receipts.map(([quantity, reversePct]) => ({ quantity, reversePct })),
});

describe("répartition d'une vente (spec 097, lot 3)", () => {
  it("plus fort reste : la somme des parts vaut le total", () => {
    expect(prorateCents(1000, [1, 1, 1])).toEqual([334, 333, 333]);
    expect(prorateCents(-1000, [1, 1, 1])).toEqual([-334, -333, -333]);
    expect(prorateCents(7, [0, 0])).toEqual([4, 3]);
    expect(lineTotalCents(12.5, 3, 10)).toBe(3375);
  });

  it("par priorité, puis les réceptions les plus anciennes encore en stock", () => {
    // Dépôt (priorité 1) : 10 reçus à 30 % puis 5 à 40 %, 8 déjà partis ⇒ 7 en stock (2 à 30 %, 5 à 40 %).
    const stock = [origin("own", 2, 9, [[9, 0]]), origin("depot", 1, 7, [[10, 30], [5, 40]])];
    expect(pickOrigins("b", 9, stock)).toEqual([
      { originId: "depot", quantity: 2, reversePct: 30 },
      { originId: "depot", quantity: 5, reversePct: 40 },
      { originId: "own", quantity: 2, reversePct: 0 },
    ]);
  });

  it("au-delà des réceptions (ajustement positif), la part de la dernière réception ; stock insuffisant refusé", () => {
    expect(pickOrigins("b", 3, [origin("o", 1, 3, [[1, 25]])])).toEqual([{ originId: "o", quantity: 3, reversePct: 25 }]);
    expect(pickOrigins("b", 1, [origin("o", 1, 1, [], 15)])).toEqual([{ originId: "o", quantity: 1, reversePct: 15 }]);
    expect(() => pickOrigins("b", 4, [origin("o", 1, 3, [[3, 0]])])).toThrow(InsufficientStock);
  });

  it("un pack : prix réparti au prorata des composants, part due par origine", () => {
    const stocks: Record<string, OriginStock[]> = { a: [origin("depot", 1, 5, [[5, 50]])], b: [origin("own", 1, 5, [[5, 0]])] };
    const allocs = allocateLine(1500, 1, [{ bookId: "a", perUnit: 1, weight: 1000 }, { bookId: "b", perUnit: 2, weight: 1000 }], (id) => stocks[id]);
    expect(allocs).toEqual([
      { bookId: "a", originId: "depot", quantity: 1, reversePct: 50, revenue: 750, due: 375 },
      { bookId: "b", originId: "own", quantity: 2, reversePct: 0, revenue: 750, due: 0 },
    ]);
  });

  it("avoir : rend les derniers exemplaires pris, aux mêmes origines et parts", () => {
    const original = [
      { bookId: "a", originId: "depot", quantity: 2, reversePct: 30, revenue: 2000 },
      { bookId: "a", originId: "own", quantity: 1, reversePct: 0, revenue: 1000 },
    ];
    const r = allocateRefund(3000, 3, 2, original, original);
    expect(r).toEqual([
      { bookId: "a", originId: "own", quantity: -1, reversePct: 0, revenue: -1000, due: 0 },
      { bookId: "a", originId: "depot", quantity: -1, reversePct: 30, revenue: -1000, due: -300 },
    ]);
  });
});
