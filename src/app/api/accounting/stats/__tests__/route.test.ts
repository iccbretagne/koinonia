import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession, createAuthScopeMocks } from "@/__mocks__/auth";

const mockRequireChurchPermission = vi.fn();
vi.mock("@/lib/auth", () => ({
  requireChurchPermission: (...args: unknown[]) => mockRequireChurchPermission(...args),
  ...createAuthScopeMocks(),
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { GET } = await import("../route");

function get(query: string) {
  return GET(new Request(`http://localhost/api/accounting/stats${query}`));
}

let seq = 0;
function request(status: string, type: string, amount: number, dept: { id: string; name: string } | null, payments: object[] = []) {
  seq++;
  return {
    id: `req-${seq}`,
    createdAt: new Date(2026, 2, seq),
    status,
    type,
    amount,
    departmentId: dept?.id ?? null,
    department: dept ? { ...dept, function: null } : null,
    payments,
    justificationId: null,
    overageOfJustificationId: null,
    _count: { attachments: 0 },
    shuttleReimbursedEntry: null,
    shuttleImportedEntry: null,
  };
}

const louange = { id: "dept-1", name: "Louange" };

describe("GET /api/accounting/stats", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 4, 15, 12, 0, 0)); // 15 mai 2026, heure locale
    mockRequireChurchPermission.mockResolvedValue(createAdminSession());
    prismaMock.financialRequest.findMany.mockResolvedValue([]);
    prismaMock.financialPayment.findMany.mockResolvedValue([]);
  });
  afterEach(() => vi.useRealTimers());

  it("exige churchId et une période valide", async () => {
    expect((await get("")).status).toBe(400);
    expect((await get("?churchId=church-1&period=week")).status).toBe(400);
  });

  it.each([
    ["month", new Date(2026, 4, 1)],
    ["quarter", new Date(2026, 3, 1)],
    ["year", new Date(2026, 0, 1)],
  ])("borne la période %s", async (period, from) => {
    const res = await get(`?churchId=church-1&period=${period}`);
    const body = await res.json();
    expect(body.dateRange.from).toBe(from.toISOString());
    expect(body.dateRange.to).toBe(new Date(2026, 4, 15, 23, 59, 59, 999).toISOString());
  });

  it("agrège la vue d'ensemble, les statuts, les types et les départements", async () => {
    prismaMock.financialRequest.findMany.mockResolvedValueOnce([
      request("APPROVED", "PURCHASE", 100, louange, [
        { amount: 60, releasedAt: new Date(), releasedAmount: 50 },
        { amount: 40, releasedAt: null, releasedAmount: null },
      ]),
      request("SUBMITTED", "PURCHASE", 30, null),
      request("PROCESSING", "REFUND", 20, louange),
      request("REJECTED", "REFUND", 10, null),
      request("CANCELLED", "PURCHASE", 5, null),
    ]);

    const body = await (await get("?churchId=church-1")).json();
    expect(body.period).toBe("year");
    expect(body.overview).toEqual({
      totalRequests: 5,
      totalAmount: 150,
      approvedAmount: 100,
      releasedAmount: 50,
      pendingAmount: 50,
      rejectedCount: 1,
      cancelledCount: 1,
      approvalRate: 25,
    });
    expect(body.byStatus).toEqual([
      { status: "APPROVED", count: 1, amount: 100 },
      { status: "SUBMITTED", count: 1, amount: 30 },
      { status: "PROCESSING", count: 1, amount: 20 },
      { status: "REJECTED", count: 1, amount: 10 },
      { status: "CANCELLED", count: 1, amount: 5 },
    ]);
    expect(body.byType).toEqual([
      { type: "PURCHASE", count: 3, amount: 135 },
      { type: "REFUND", count: 2, amount: 30 },
    ]);
    expect(body.byDepartment).toEqual([
      { name: "Louange", count: 2, amount: 120, released: 50 },
      { name: "Personnel", count: 3, amount: 45, released: 0 },
    ]);
    // Suivi de l'argent versé (spec 078) : même « versé » que la vue d'ensemble ; une tranche
    // reste à verser, les 50 € sont donc « à justifier ».
    expect(body.fundTracking.totals).toEqual({ released: 50, justified: 0, returned: 0, returnDue: 0, toJustify: 50, shuttle: 0, beforeTracking: 0 });
    expect(body.fundTracking.totals.released).toBe(body.overview.releasedAmount);
  });

  it("n'a pas de taux d'approbation sans demande éligible", async () => {
    prismaMock.financialRequest.findMany.mockResolvedValueOnce([request("CANCELLED", "PURCHASE", 5, null)]);
    const body = await (await get("?churchId=church-1")).json();
    expect(body.overview.approvalRate).toBeNull();
  });

  it("borne une période passée à sa fin, et une période libre à ses dates", async () => {
    let body = await (await get("?churchId=church-1&period=month&offset=-2")).json();
    expect(body.dateRange).toEqual({ from: new Date(2026, 2, 1).toISOString(), to: new Date(2026, 2, 31, 23, 59, 59, 999).toISOString() });
    body = await (await get("?churchId=church-1&period=year&offset=-1")).json();
    expect(body.dateRange.to).toBe(new Date(2025, 11, 31, 23, 59, 59, 999).toISOString());
    body = await (await get("?churchId=church-1&period=custom&from=2024-09-01&to=2025-06-30")).json();
    expect(body.dateRange).toEqual({ from: new Date(2024, 8, 1).toISOString(), to: new Date(2025, 5, 30, 23, 59, 59, 999).toISOString() });
    expect(body.byMonth).toHaveLength(10);
    expect(body.byMonth[0].month).toBe("2024-09");
  });

  it("refuse un décalage vers le futur ou des dates libres incohérentes", async () => {
    for (const q of ["period=month&offset=1", "period=month&offset=x", "period=custom&from=2026-02-01", "period=custom&from=2026-02-01&to=2026-01-01", "period=custom&from=2019-01-01&to=2026-01-01"]) {
      expect((await get(`?churchId=church-1&${q}`)).status).toBe(400);
    }
    expect(mockRequireChurchPermission).not.toHaveBeenCalled();
  });

  it("trace la tendance (6 mois au moins jusqu'à la fin de la période) et liste les paiements en retard", async () => {
    prismaMock.financialRequest.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        { createdAt: new Date(2026, 4, 2), amount: 70 },
        { createdAt: new Date(2025, 11, 10), amount: 30 },
        { createdAt: new Date(2025, 10, 30), amount: 999 }, // hors fenêtre
      ]);
    prismaMock.financialPayment.findMany
      .mockResolvedValueOnce([
        { releasedAt: new Date(2026, 3, 3), releasedAmount: null, amount: 40 },
        { releasedAt: new Date(2026, 3, 9), releasedAmount: 15, amount: 20 },
        { releasedAt: null, releasedAmount: null, amount: 5 },
      ])
      .mockResolvedValueOnce([
        { id: "p1", amount: 25, scheduledDate: new Date("2026-05-01T00:00:00Z"), request: { id: "r1", label: "Sono" } },
      ]);

    const body = await (await get("?churchId=church-1")).json();
    // Année en cours (janvier → 15 mai) : 5 mois, complétés par décembre.
    expect(body.byMonth).toHaveLength(6);
    expect(body.byMonth[0]).toEqual({ month: "2025-12", submitted: 30, released: 0 });
    expect(body.byMonth[4]).toEqual({ month: "2026-04", submitted: 0, released: 55 });
    expect(body.byMonth[5]).toEqual({ month: "2026-05", submitted: 70, released: 0 });
    expect(body.overduePayments).toEqual([
      { id: "p1", requestId: "r1", requestLabel: "Sono", amount: 25, scheduledDate: "2026-05-01T00:00:00.000Z" },
    ]);
  });
});
