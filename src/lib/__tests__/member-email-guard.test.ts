import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Session } from "next-auth";
import { prismaMock } from "@/__mocks__/prisma";
import { createAuthScopeMocks, createSession, fakeHasChurchPermission } from "@/__mocks__/auth";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ ...createAuthScopeMocks(), hasChurchPermission: fakeHasChurchPermission }));

const { assertCanChangeMemberEmail, assertCanLinkAccountToMember } = await import("../member-scope");
const { TEAM_ACCESS_FUNCTIONS, PERSONAL_DATA_FUNCTIONS } = await import("../department-functions");

const session = (role: string, departmentIds: string[] = []): Session =>
  createSession({
    churchRoles: [
      {
        id: "r1",
        churchId: "church-1",
        role: role as never,
        ministryId: null,
        church: { id: "church-1", name: "ICC", slug: "icc" },
        departments: departmentIds.map((id) => ({ department: { id, name: id } })),
      },
    ],
  });
const member = { id: "m1", email: "avant@example.com" };

/** Premier compte : Secrétariat ; second : équipe à accès hors du périmètre. */
const counts = (secretariat: number, outside: number) =>
  prismaMock.department.count.mockResolvedValueOnce(secretariat).mockResolvedValueOnce(outside);

describe("email et liaison d'une fiche d'équipe à accès", () => {
  beforeEach(() => {
    prismaMock.department.count.mockReset();
  });

  it("un email inchangé ou absent ne demande rien", async () => {
    await assertCanChangeMemberEmail(session("DISCIPLE_MAKER"), "church-1", member, undefined);
    await assertCanChangeMemberEmail(session("DISCIPLE_MAKER"), "church-1", member, "avant@example.com");
    await assertCanChangeMemberEmail(session("DISCIPLE_MAKER"), "church-1", { id: "m1", email: null }, null);
    expect(prismaMock.department.count).not.toHaveBeenCalled();
  });

  it("refuse un Faiseur de Disciples ou un responsable d'un autre département", async () => {
    for (const s of [session("DISCIPLE_MAKER"), session("DEPARTMENT_HEAD", ["dept-chorale"])]) {
      counts(0, 1);
      await expect(assertCanChangeMemberEmail(s, "church-1", member, "apres@example.com")).rejects.toMatchObject({ statusCode: 403 });
    }
    expect(prismaMock.department.count).toHaveBeenLastCalledWith({
      where: {
        AND: [
          { OR: [{ memberDepts: { some: { memberId: "m1" } } }] },
          { function: { in: [...TEAM_ACCESS_FUNCTIONS] } },
          { id: { notIn: ["dept-chorale"] } },
        ],
      },
    });
  });

  it("accepte une fiche sans équipe hors du périmètre", async () => {
    counts(0, 0);
    await expect(assertCanChangeMemberEmail(session("DISCIPLE_MAKER"), "church-1", member, "apres@example.com")).resolves.toBeUndefined();
  });

  it("une fiche du Secrétariat reste réservée à qui nomme les Admins et Secrétaires", async () => {
    counts(1, 0);
    await expect(assertCanLinkAccountToMember(session("SECRETARY"), "church-1", { memberId: "m1" })).rejects.toMatchObject({ statusCode: 403 });
    counts(1, 0);
    await expect(assertCanLinkAccountToMember(session("ADMIN"), "church-1", { memberId: "m1" })).resolves.toBeUndefined();
  });

  it("toute fonction qui ouvre des dossiers de personnes est une équipe à accès", () => {
    expect(PERSONAL_DATA_FUNCTIONS.filter((f) => !TEAM_ACCESS_FUNCTIONS.includes(f))).toEqual([]);
  });
});
