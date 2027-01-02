import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/prisma", () => ({ prisma: {} }));
import { isDepositPending, shuttleFieldsFor } from "../shuttle-fields";
import { isRequestArchived } from "../archive";
import { shuttleByNature } from "../stats";

describe("shuttleFieldsFor", () => {
  it("ignore les champs hors de la Navette", () => {
    expect(shuttleFieldsFor("PHOTOS", { shuttleNature: "FUEL", shuttleLiters: 30 })).toEqual({
      shuttleNature: null, shuttleVendor: null, shuttleLiters: null, shuttleKm: null,
    });
    expect(shuttleFieldsFor(null, { shuttleNature: "FUEL" }).shuttleNature).toBeNull();
  });

  it("garde chaque précision pour la nature qui la porte", () => {
    expect(shuttleFieldsFor("NAVETTE", { shuttleNature: "FUEL", shuttleVendor: " Total ", shuttleLiters: 35.456, shuttleKm: 120 })).toEqual({
      shuttleNature: "FUEL", shuttleVendor: "Total", shuttleLiters: 35.46, shuttleKm: null,
    });
    expect(shuttleFieldsFor("NAVETTE", { shuttleNature: "MILEAGE", shuttleVendor: "X", shuttleLiters: 10, shuttleKm: 120.4 })).toEqual({
      shuttleNature: "MILEAGE", shuttleVendor: null, shuttleLiters: null, shuttleKm: 120,
    });
  });

  it("refuse une nature inconnue", () => {
    expect(shuttleFieldsFor("NAVETTE", { shuttleNature: "TRAIN" }).shuttleNature).toBeNull();
  });
});

describe("caution à rendre", () => {
  const base = { status: "APPROVED", archivedAt: new Date(), pieceRequestedAt: null, payments: [{ releasedAt: new Date() }], justification: null };

  it("une caution validée non rendue attend la compta, même archivée", () => {
    expect(isDepositPending({ ...base, shuttleNature: "DEPOSIT" })).toBe(true);
    expect(isRequestArchived({ ...base, shuttleNature: "DEPOSIT" })).toBe(false);
  });

  it("rendue, ou pas encore validée : rien à suivre", () => {
    expect(isDepositPending({ ...base, shuttleNature: "DEPOSIT", depositReturnedAt: new Date() })).toBe(false);
    expect(isDepositPending({ ...base, status: "PROCESSING", shuttleNature: "DEPOSIT" })).toBe(false);
    expect(isDepositPending({ ...base, shuttleNature: "FUEL" })).toBe(false);
    expect(isRequestArchived({ ...base, shuttleNature: "DEPOSIT", depositReturnedAt: new Date() })).toBe(true);
  });
});

describe("shuttleByNature", () => {
  it("cumule par nature, hors annulées et rejetées, en marquant la reprise", () => {
    const rows = [
      { status: "APPROVED", amount: 60, shuttleNature: "FUEL", shuttleLiters: 30, shuttleKm: null, imported: false },
      { status: "APPROVED", amount: "40.5", shuttleNature: "FUEL", shuttleLiters: 20, shuttleKm: null, imported: true },
      { status: "REJECTED", amount: 99, shuttleNature: "FUEL", shuttleLiters: 50, shuttleKm: null, imported: false },
      { status: "SUBMITTED", amount: 500, shuttleNature: "DEPOSIT", shuttleLiters: null, shuttleKm: null, imported: false },
    ];
    expect(shuttleByNature(rows)).toEqual([
      { nature: "DEPOSIT", label: "Caution versée", count: 1, amount: 500, importedAmount: 0, liters: 0, km: 0 },
      { nature: "FUEL", label: "Carburant", count: 2, amount: 100.5, importedAmount: 40.5, liters: 50, km: 0 },
    ]);
  });
});
