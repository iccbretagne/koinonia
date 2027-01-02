import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import type { RawLine } from "../services/ledger";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));
vi.mock("@/modules/accounting", () => ({ listTreasuryPayments: vi.fn(), listTreasuryReturns: vi.fn() }));

const { lastCollection } = await import("../services/reports");

const line = (over: Partial<RawLine>): RawLine => ({
  id: Math.random().toString(36), source: "treasury", kind: "ENTRY", accountId: "caisse", accountName: "Caisse",
  direction: "IN", categoryId: "c", categoryName: "Offrandes", categorySystem: null, purposeId: null, purposeName: null,
  method: "CASH", amount: 0, date: "2026-12-27", label: "Collecte", thirdParty: null, depositRef: null, collectionId: null,
  transferGroupId: null, hasReceipt: false, link: null, createdAt: "2026-12-27T12:00:00Z", ...over,
} as RawLine);

describe("dernière collecte du tableau de bord", () => {
  it("prend la plus récente jusqu'à aujourd'hui et totalise par catégorie, espèces et chèques réunis", () => {
    const lines = [
      line({ collectionId: "old", date: "2026-12-20", amount: 100 }),
      line({ collectionId: "new", categoryName: "Dîmes", method: "CASH", amount: 300 }),
      line({ collectionId: "new", categoryName: "Dîmes", method: "CHEQUE", amount: 45 }),
      line({ collectionId: "new", categoryName: "Offrandes", amount: 172 }),
      line({ collectionId: "new", categoryName: "Offrande spéciale", purposeName: "Mission", amount: 50 }),
      line({ collectionId: "future", date: "2027-01-03", amount: 999 }),
      line({ date: "2026-12-28", amount: 10 }),
    ];
    expect(lastCollection(lines, "2026-12-31")).toEqual({
      date: "2026-12-27",
      label: "Collecte",
      total: 567,
      lines: [
        { name: "Dîmes", amount: 345 },
        { name: "Offrandes", amount: 172 },
        { name: "Mission", amount: 50 },
      ],
    });
  });

  it("rien sans collecte", () => {
    expect(lastCollection([line({ amount: 10 })], "2026-12-31")).toBeNull();
  });
});
