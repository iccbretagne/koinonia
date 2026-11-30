// Spec 095 — gardes média en prédicat à session (`canMediaView`/`canMediaUpload`/`canMediaReview`),
// utilisables avec une session reconstruite (assistant IA, ticket d'import, ADR-0035).
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession, createDepartmentHeadSession, createSecretarySession, createStarSession, createSuperAdminSession } from "@/__mocks__/auth";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: vi.fn(), handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
}));

const { canMediaView, canMediaUpload, canMediaReview } = await import("@/lib/auth");

const PHOTO = { id: "dept-photo", name: "Photos" };
const COMM = { id: "dept-comm", name: "Communication" };

const gates = async (session: Parameters<typeof canMediaView>[0], churchId = "church-1") => ({
  view: await canMediaView(session, churchId, "PHOTOS"),
  upload: await canMediaUpload(session, churchId, "PHOTOS"),
  review: await canMediaReview(session, churchId, "PHOTOS"),
});

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.department.findMany.mockImplementation(({ where }: { where: { function: string } }) =>
    Promise.resolve(where.function === "PHOTOS" ? [{ id: PHOTO.id }] : [])
  );
  prismaMock.department.count.mockImplementation(({ where }: { where: { id: { in: string[] } } }) =>
    Promise.resolve(where.id.in.includes(COMM.id) ? 1 : 0)
  );
});

describe("gardes média à session", () => {
  it("Admin et Super Admin : tout", async () => {
    expect(await gates(createAdminSession())).toEqual({ view: true, upload: true, review: true });
    expect(await gates(createSuperAdminSession())).toEqual({ view: true, upload: true, review: true });
  });

  it("Secrétaire : voit et envoie, ne valide pas (donc pas de ticket d'import)", async () => {
    expect(await gates(createSecretarySession())).toEqual({ view: true, upload: true, review: false });
  });

  it("équipe Photos : tout, par l'équipe", async () => {
    expect(await gates(createDepartmentHeadSession([PHOTO]))).toEqual({ view: true, upload: true, review: true });
  });

  it("Communication : voit et envoie, ne valide pas", async () => {
    expect(await gates(createDepartmentHeadSession([COMM]))).toEqual({ view: true, upload: true, review: false });
  });

  it("STAR hors équipe, ou autre église : rien", async () => {
    expect(await gates(createStarSession())).toEqual({ view: false, upload: false, review: false });
    expect(await gates(createAdminSession(), "church-2")).toEqual({ view: false, upload: false, review: false });
  });
});
