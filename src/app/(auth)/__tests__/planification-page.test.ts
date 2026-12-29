import { describe, it, expect, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn().mockResolvedValue({}), getCurrentChurchId: vi.fn().mockResolvedValue("church-1") }));
vi.mock("@/modules/agenda/auth", () => ({ requireAgendaManage: vi.fn() }));
vi.mock("@/components/ui", () => ({ PageHeader: () => null }));
vi.mock("../pastoral/planification/ScheduleDashboard", () => ({ default: () => null }));

const { default: Page } = await import("../pastoral/planification/page");

describe("planification des rendez-vous", () => {
  it("ne charge que les champs utiles, sans motif ni message", async () => {
    prismaMock.appointmentRequest.findMany.mockResolvedValue([]);
    await Page();
    const args = prismaMock.appointmentRequest.findMany.mock.calls[0][0];
    expect(args.include).toBeUndefined();
    expect(Object.keys(args.select).sort()).toEqual(
      ["assignedTo", "email", "firstName", "id", "lastName", "qualificationNote", "qualifiedAt", "qualifiedBy"]
    );
  });
});
