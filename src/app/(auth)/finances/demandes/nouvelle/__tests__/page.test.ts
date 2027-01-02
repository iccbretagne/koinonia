/** Page « Nouvelle demande » comptable : droits, départements proposés, correction d'une demande rejetée. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement } from "react";
import { createSession, createAdminSession, createDepartmentHeadSession } from "@/__mocks__/auth";
import { prismaMock } from "@/__mocks__/prisma";

const mockSession = vi.fn();
vi.mock("next/headers", () => ({ cookies: async () => new Map(), headers: async () => new Headers() }));
vi.mock("@/lib/auth", () => ({
  requireAuth: () => mockSession(),
  getCurrentChurchId: async () => "church-1",
}));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT:${url}`);
  },
}));
vi.mock("../NewRequestForm", () => ({ default: function NewRequestForm() { return null; } }));

const Page = (await import("../page")).default;

async function formProps(params: Record<string, string> = {}) {
  const page = (await Page({ searchParams: Promise.resolve(params) })) as ReactElement<{ children: ReactElement[] }>;
  const form = (page.props.children as ReactElement<Record<string, unknown>>[])[1];
  return form.props as Record<string, unknown>;
}

const dept = (id: string, name: string, ministry = "M") => ({ id, name, ministry: { name: ministry } });

function ministerSession() {
  return createSession({
    churchRoles: [{ id: "r", churchId: "church-1", role: "MINISTER", ministryId: "min-1", church: { id: "church-1", name: "R", slug: "r" }, departments: [] }],
  });
}

describe("NewAccountingRequestPage", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.department.findMany.mockResolvedValue([dept("all-1", "Tous")] as never);
    prismaMock.financialRequest.findFirst.mockResolvedValue(null);
  });

  it("renvoie vers la liste sans accounting:submit ni profil pastoral", async () => {
    mockSession.mockResolvedValue(createSession({
      churchRoles: [{ id: "r", churchId: "church-1", role: "STAR", ministryId: null, church: { id: "church-1", name: "R", slug: "r" }, departments: [] }],
    }));
    await expect(formProps()).rejects.toThrow("REDIRECT:/finances/demandes");
  });

  it("propose tous les départements de l'église à l'administration", async () => {
    mockSession.mockResolvedValue(createAdminSession());
    const props = await formProps();
    expect(props.departments).toEqual([dept("all-1", "Tous")]);
    expect(props.correction).toBeNull();
    expect(props.redirectTo).toBe("/finances/demandes");
    expect(prismaMock.userChurchRole.findMany).not.toHaveBeenCalled();
  });

  it("propose à un pasteur sans rôle tous les départements", async () => {
    mockSession.mockResolvedValue(createSession({ churchRoles: [], pastoralChurchIds: ["church-1"] }));
    expect((await formProps()).departments).toEqual([dept("all-1", "Tous")]);
  });

  it("propose à un Ministre les départements de ses ministères", async () => {
    mockSession.mockResolvedValue(ministerSession());
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ ministryId: "min-1", departments: [] }, { ministryId: null, departments: [] }] as never);
    prismaMock.department.findMany
      .mockResolvedValueOnce([{ id: "m-1" }] as never)
      .mockResolvedValueOnce([dept("m-1", "Choristes")] as never);
    expect((await formProps()).departments).toEqual([dept("m-1", "Choristes")]);
    expect(prismaMock.department.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { ministryId: { in: ["min-1"] } } }));
  });

  it("à défaut de ministère, un Ministre retombe sur tous les départements", async () => {
    mockSession.mockResolvedValue(ministerSession());
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ ministryId: null, departments: [] }] as never);
    expect((await formProps()).departments).toEqual([dept("all-1", "Tous")]);
  });

  it("propose à un responsable ses départements seulement", async () => {
    mockSession.mockResolvedValue(createDepartmentHeadSession([{ id: "d", name: "D" }]));
    prismaMock.userChurchRole.findMany.mockResolvedValue([
      { ministryId: null, departments: [{ departmentId: "d-2" }, { departmentId: "d-1" }] },
    ] as never);
    prismaMock.department.findMany.mockResolvedValueOnce([dept("d-1", "Accueil"), dept("d-2", "Son")] as never);
    expect((await formProps()).departments).toEqual([dept("d-1", "Accueil"), dept("d-2", "Son")]);
    expect(prismaMock.department.findMany).toHaveBeenCalledTimes(1);
    expect(prismaMock.department.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ["d-2", "d-1"] } } }));
  });

  it("préremplit la correction d'une demande rejetée, depuis « Mes demandes »", async () => {
    mockSession.mockResolvedValue(createAdminSession());
    prismaMock.financialRequest.findFirst.mockResolvedValue({
      id: "fr-1", type: "PURCHASE", departmentId: "d-1", label: "Sono", description: null, amount: { toString: () => "12.50" }, _count: { attachments: 2 },
    } as never);
    const props = await formProps({ correctionOf: "fr-1", from: "requests" });
    expect(props.correction).toEqual({
      id: "fr-1", type: "PURCHASE", departmentId: "d-1", label: "Sono", description: null, amount: "12.50", attachmentCount: 2,
    });
    expect(props.redirectTo).toBe("/demandes");
    expect(prismaMock.financialRequest.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "fr-1", churchId: "church-1", submittedById: "user-1", status: "REJECTED" } })
    );
  });

  describe("modifier (spec 098)", () => {
    const pending = (p: Record<string, unknown> = {}) => ({
      id: "fr-2", status: "SUBMITTED", type: "EXPENSE_REPORT", departmentId: "all-1", label: "Câbles", description: "XLR",
      amount: { toString: () => "45" }, seriesId: null, overageOfJustificationId: null,
      shuttleReimbursedEntry: null, shuttleImportedEntry: null, ...p,
    });

    it("préremplit sa demande en attente et revient à la fiche", async () => {
      mockSession.mockResolvedValue(createAdminSession());
      prismaMock.financialRequest.findFirst.mockResolvedValue(pending() as never);
      const props = await formProps({ modifier: "fr-2" });
      expect(props.edit).toEqual({
        id: "fr-2", type: "EXPENSE_REPORT", departmentId: "all-1", label: "Câbles", description: "XLR", amount: "45",
        fromShuttle: false, inSeries: false, isComplement: false,
      });
      expect(props.correction).toBeNull();
      expect(props.redirectTo).toBe("/finances/demandes/fr-2");
      expect(prismaMock.financialRequest.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({ where: { id: "fr-2", churchId: "church-1", submittedById: "user-1" } })
      );
    });

    it("renvoie à la fiche une demande qui n'est plus en attente", async () => {
      mockSession.mockResolvedValue(createAdminSession());
      prismaMock.financialRequest.findFirst.mockResolvedValue(pending({ status: "PROCESSING" }) as never);
      await expect(formProps({ modifier: "fr-2" })).rejects.toThrow("REDIRECT:/finances/demandes/fr-2");
    });

    it("laisse un STAR modifier sa note issue de la navette, garde son département proposé", async () => {
      mockSession.mockResolvedValue(createSession({
        churchRoles: [{ id: "r", churchId: "church-1", role: "STAR", ministryId: null, church: { id: "church-1", name: "R", slug: "r" }, departments: [] }],
      }));
      prismaMock.userChurchRole.findMany.mockResolvedValue([{ ministryId: null, departments: [] }] as never);
      prismaMock.department.findMany.mockResolvedValue([dept("all-1", "Tous")] as never);
      prismaMock.financialRequest.findFirst.mockResolvedValue(pending({ departmentId: "nav", shuttleReimbursedEntry: { id: "e" } }) as never);
      prismaMock.department.findFirst.mockResolvedValue(dept("nav", "Navette") as never);
      const props = await formProps({ modifier: "fr-2" });
      expect((props.edit as { fromShuttle: boolean }).fromShuttle).toBe(true);
      expect(props.departments).toEqual([dept("nav", "Navette"), dept("all-1", "Tous")]);
      expect(prismaMock.department.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: "nav", ministry: { churchId: "church-1" } } }));
    });

    it("refuse un STAR sans demande à modifier", async () => {
      mockSession.mockResolvedValue(createSession({
        churchRoles: [{ id: "r", churchId: "church-1", role: "STAR", ministryId: null, church: { id: "church-1", name: "R", slug: "r" }, departments: [] }],
      }));
      await expect(formProps({ modifier: "autre" })).rejects.toThrow("REDIRECT:/finances/demandes");
    });
  });
});
