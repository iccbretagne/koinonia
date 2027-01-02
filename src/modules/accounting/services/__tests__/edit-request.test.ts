/**
 * Tests — spec 098 : le demandeur modifie sa demande comptable en attente (Prisma mocké).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));
const assertOverageAllowed = vi.fn();
vi.mock("../justifications", () => ({ assertOverageAllowed: (...a: unknown[]) => assertOverageAllowed(...a) }));

const { editRequest } = await import("../requests");

const actor = { userId: "user-1", churchId: "church-1" };
const input = { type: "BUDGET_ADVANCE" as const, label: "Micros", description: "", amount: 80, departmentId: "dept-b" };

const request = (p: Record<string, unknown> = {}) => ({
  id: "req-1",
  churchId: "church-1",
  submittedById: "user-1",
  status: "SUBMITTED",
  type: "EXPENSE_REPORT",
  label: "Sono",
  description: null,
  amount: 120,
  departmentId: "dept-a",
  seriesId: null,
  overageOfJustificationId: null,
  shuttleReimbursedEntry: null,
  shuttleImportedEntry: null,
  ...p,
});

const status = async (p: Promise<unknown>) => p.then(() => 200, (e: { statusCode?: number }) => e.statusCode);

describe("editRequest", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.financialRequest.findUnique.mockResolvedValue(request());
    prismaMock.department.findFirst.mockResolvedValue({ id: "dept-b" });
    prismaMock.financialRequest.updateMany.mockResolvedValue({ count: 1 });
    prismaMock.financialRequest.findUniqueOrThrow.mockResolvedValue({ id: "req-1" });
  });

  it("modifie tous les champs, date la modification et journalise avant/après", async () => {
    await editRequest("req-1", actor, input);
    expect(prismaMock.department.findFirst).toHaveBeenCalledWith({ where: { id: "dept-b", ministry: { churchId: "church-1" } } });
    expect(prismaMock.financialRequest.updateMany).toHaveBeenCalledWith({
      where: { id: "req-1", status: "SUBMITTED" },
      data: { type: "BUDGET_ADVANCE", label: "Micros", description: null, amount: 80, departmentId: "dept-b", shuttleNature: null, shuttleVendor: null, shuttleLiters: null, shuttleKm: null, editedAt: expect.any(Date) },
    });
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({
      action: "UPDATE",
      entityType: "FinancialRequest",
      entityId: "req-1",
      details: {
        edit: {
          type: { before: "EXPENSE_REPORT", after: "BUDGET_ADVANCE" },
          label: { before: "Sono", after: "Micros" },
          amount: { before: 120, after: 80 },
          departmentId: { before: "dept-a", after: "dept-b" },
        },
      },
    }));
  });

  it("accepte une demande personnelle (sans département)", async () => {
    expect(await status(editRequest("req-1", actor, { ...input, departmentId: null }))).toBe(200);
    expect(prismaMock.department.findFirst).not.toHaveBeenCalled();
  });

  it("refuse une autre église, un autre que le demandeur, une demande qui n'est plus en attente", async () => {
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ churchId: "church-2" }));
    expect(await status(editRequest("req-1", actor, input))).toBe(404);
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ submittedById: "someone" }));
    expect(await status(editRequest("req-1", actor, input))).toBe(403);
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ status: "PROCESSING" }));
    expect(await status(editRequest("req-1", actor, input))).toBe(400);
    expect(prismaMock.financialRequest.updateMany).not.toHaveBeenCalled();
  });

  it("refuse si la compta a pris la demande en charge entre-temps, sans journaliser", async () => {
    prismaMock.financialRequest.updateMany.mockResolvedValue({ count: 0 });
    expect(await status(editRequest("req-1", actor, input))).toBe(400);
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("refuse un département d'une autre église", async () => {
    prismaMock.department.findFirst.mockResolvedValue(null);
    expect(await status(editRequest("req-1", actor, input))).toBe(404);
  });

  it("garde un département à une occurrence de série", async () => {
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ seriesId: "s-1" }));
    expect(await status(editRequest("req-1", actor, { ...input, departmentId: null }))).toBe(400);
    expect(await status(editRequest("req-1", actor, input))).toBe(200);
  });

  it("borne un complément au dépassement restant, montant actuel compris, en note de frais", async () => {
    assertOverageAllowed.mockResolvedValue({ remaining: 20 });
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ overageOfJustificationId: "j-1", amount: 50 }));
    expect(await status(editRequest("req-1", actor, input))).toBe(400);
    expect(await status(editRequest("req-1", actor, { ...input, type: "EXPENSE_REPORT", amount: 70 }))).toBe(200);
    expect(await status(editRequest("req-1", actor, { ...input, type: "EXPENSE_REPORT", amount: 70.01 }))).toBe(400);
  });

  it("ne change que l'intitulé et la description d'une note issue de la navette", async () => {
    const shuttle = request({ shuttleReimbursedEntry: { id: "e-1" }, departmentId: "dept-b" });
    prismaMock.financialRequest.findUnique.mockResolvedValue(shuttle);
    const same = { type: "EXPENSE_REPORT" as const, amount: 120, departmentId: "dept-b" };
    expect(await status(editRequest("req-1", actor, { ...same, label: "Péage", description: "A84" }))).toBe(200);
    expect(await status(editRequest("req-1", actor, { ...same, label: "Péage", amount: 130 }))).toBe(400);
    expect(await status(editRequest("req-1", actor, { ...same, label: "Péage", type: "BUDGET_ADVANCE" }))).toBe(400);
    prismaMock.financialRequest.findUnique.mockResolvedValue(request({ shuttleImportedEntry: { id: "e-2" } }));
    expect(await status(editRequest("req-1", actor, { ...same, label: "Péage" }))).toBe(400);
  });
});
