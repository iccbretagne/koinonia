import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { responsibleDepartmentIds } = await import("../scope");

describe("responsibleDepartmentIds", () => {
  beforeEach(() => vi.clearAllMocks());

  it("Ministre aussi Responsable ailleurs : ses ministères et ses départements assignés", async () => {
    prismaMock.userChurchRole.findMany.mockResolvedValue([
      { ministryId: "m1", departments: [] },
      { ministryId: null, departments: [{ departmentId: "autre" }, { departmentId: "d1" }] },
    ]);
    prismaMock.department.findMany.mockResolvedValue([{ id: "d1" }, { id: "d2" }]);
    expect((await responsibleDepartmentIds("u1", "c1")).sort()).toEqual(["autre", "d1", "d2"]);
  });

  it("Responsable seul : ses départements, sans autre requête", async () => {
    prismaMock.userChurchRole.findMany.mockResolvedValue([{ ministryId: null, departments: [{ departmentId: "d1" }] }]);
    expect(await responsibleDepartmentIds("u1", "c1")).toEqual(["d1"]);
    expect(prismaMock.department.findMany).not.toHaveBeenCalled();
  });
});
