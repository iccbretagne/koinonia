import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Session } from "next-auth";
import type { Role } from "@/generated/prisma/client";
import { prismaMock } from "@/__mocks__/prisma";
import { createSession, createSuperAdminSession } from "@/__mocks__/auth";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn(), getCurrentChurchId: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NEXT_NOT_FOUND"); } }));


const { getBookshopAccess, hasBookshopAccess, requireBookshop, requireBookshopPage } = await import("../auth");
const { requireAuth, getCurrentChurchId } = await import("@/lib/auth");

function session(role: Role, opts: { churchId?: string; departments?: string[]; ministryId?: string | null } = {}): Session {
  const churchId = opts.churchId ?? "church-1";
  return createSession({
    id: "user-1",
    churchRoles: [
      {
        id: "r",
        churchId,
        role,
        ministryId: opts.ministryId ?? null,
        church: { id: churchId, name: "ICC", slug: "icc" },
        departments: (opts.departments ?? []).map((id) => ({ department: { id, name: id }, isDeputy: false })),
      },
    ] as Session["user"]["churchRoles"],
  });
}

const access = (s: Session) => getBookshopAccess(s, "church-1", prismaMock as never);

describe("accès à la librairie (spec 097, lot 0)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.department.findMany.mockResolvedValue([{ id: "dept-lib" }] as never);
    prismaMock.memberUserLink.findUnique.mockResolvedValue(null);
    prismaMock.memberDepartment.count.mockResolvedValue(0);
  });

  it("ne cherche que les départements LIBRAIRIE de l'église", async () => {
    await access(session("STAR"));
    expect(prismaMock.department.findMany).toHaveBeenCalledWith({
      where: { function: "LIBRAIRIE", ministry: { churchId: "church-1" } },
      select: { id: true },
    });
  });

  it("le Super Admin a toutes les capacités", async () => {
    expect(await access(createSuperAdminSession())).toMatchObject({ view: true, sell: true, manage: true, treasury: true, order: true });
  });

  it("l'Admin a toutes les capacités, même sans équipe", async () => {
    prismaMock.department.findMany.mockResolvedValue([]);
    expect(await access(session("ADMIN"))).toEqual({ view: true, sell: true, manage: true, treasury: true, order: true, team: false, lead: false });
  });

  it("la Secrétaire consulte et commande", async () => {
    expect(await access(session("SECRETARY"))).toMatchObject({ view: true, sell: false, manage: false, treasury: false, order: true });
  });

  it("le Comptable consulte et tient la trésorerie", async () => {
    expect(await access(session("ACCOUNTANT"))).toMatchObject({ view: true, sell: false, manage: false, treasury: true, order: false });
  });

  it.each<Role>(["STAR", "DEPARTMENT_HEAD", "MINISTER", "DISCIPLE_MAKER", "REPORTER", "PASTORAL_CARE_REFERENT"])(
    "%s hors équipe n'a aucun accès",
    async (role) => {
      const a = await access(session(role));
      expect(hasBookshopAccess(a)).toBe(false);
    }
  );

  it("un STAR dont la fiche est dans le département Librairie vend, consulte et commande, sans gérer", async () => {
    prismaMock.memberUserLink.findUnique.mockResolvedValue({ memberId: "m1" } as never);
    prismaMock.memberDepartment.count.mockResolvedValue(1);
    expect(await access(session("STAR"))).toEqual({ view: true, sell: true, manage: false, treasury: false, order: true, team: true, lead: false });
    expect(prismaMock.memberDepartment.count).toHaveBeenCalledWith({ where: { memberId: "m1", departmentId: { in: ["dept-lib"] } } });
  });

  it("le responsable (ou adjoint) du département Librairie gère", async () => {
    expect(await access(session("DEPARTMENT_HEAD", { departments: ["dept-lib"] }))).toEqual({
      view: true, sell: true, manage: true, treasury: false, order: true, team: true, lead: true,
    });
  });

  it("le Ministre du ministère qui porte le département n'y gagne rien", async () => {
    expect(hasBookshopAccess(await access(session("MINISTER", { ministryId: "min-1" })))).toBe(false);
  });

  it("un responsable d'un département d'une autre fonction n'a rien", async () => {
    expect(hasBookshopAccess(await access(session("DEPARTMENT_HEAD", { departments: ["dept-son"] })))).toBe(false);
  });

  it("un rôle dans une autre église ne donne rien", async () => {
    expect(hasBookshopAccess(await access(session("ADMIN", { churchId: "church-2" })))).toBe(false);
  });

  it("un membre retiré du département perd l'accès à l'appel suivant", async () => {
    prismaMock.memberUserLink.findUnique.mockResolvedValue({ memberId: "m1" } as never);
    prismaMock.memberDepartment.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    expect(hasBookshopAccess(await access(session("STAR")))).toBe(true);
    expect(hasBookshopAccess(await access(session("STAR")))).toBe(false);
  });

  it("garde d'API : 404 sans aucune capacité, 403 si la capacité manque, l'une des capacités suffit", async () => {
    vi.mocked(requireAuth).mockResolvedValue(session("STAR"));
    await expect(requireBookshop("view", "church-1")).rejects.toMatchObject({ statusCode: 404 });
    vi.mocked(requireAuth).mockResolvedValue(session("SECRETARY"));
    await expect(requireBookshop("manage", "church-1")).rejects.toMatchObject({ statusCode: 403 });
    await expect(requireBookshop(["sell", "order"], "church-1")).resolves.toMatchObject({ churchId: "church-1" });
  });

  it("garde d'écran : `writable` faux pendant la reprise depuis eLib (lot 8a)", async () => {
    vi.mocked(requireAuth).mockResolvedValue(session("ADMIN"));
    vi.mocked(getCurrentChurchId).mockResolvedValue("church-1");
    prismaMock.bookshopSettings.findUnique.mockResolvedValue({ importStatus: "IMPORTING", importedAt: null, importReport: null } as never);
    await expect(requireBookshopPage("catalogue")).resolves.toMatchObject({ writable: false });
    prismaMock.bookshopSettings.findUnique.mockResolvedValue(null);
    await expect(requireBookshopPage("catalogue")).resolves.toMatchObject({ writable: true });
    vi.mocked(requireAuth).mockResolvedValue(session("STAR"));
    await expect(requireBookshopPage("catalogue")).rejects.toThrow("NEXT_NOT_FOUND");
  });
});
