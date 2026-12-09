/** Tests — spec 100 : brouillons (secret, étape monotone, purge), événement du jour, comptage. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { createHash } from "node:crypto";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { createDraft, updateDraft, purgeDrafts, draftFunnel } = await import("../services/drafts");
const { parisDayBounds, pickWelcomeEvent, setIntegrationCount } = await import("../services/welcome");

const sha = (s: string) => createHash("sha256").update(s).digest("hex");

beforeEach(() => {
  vi.clearAllMocks();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  prismaMock.$transaction.mockImplementation(async (fn: any) => fn(prismaMock));
});

describe("brouillons du formulaire", () => {
  it("création : secret rendu une fois, empreinte seule en base, événement du jour", async () => {
    prismaMock.church.findUnique.mockResolvedValue({ id: "c1" } as never);
    prismaMock.event.findMany.mockResolvedValue([{ id: "e1", title: "Culte", date: new Date("2026-12-13T09:00:00Z") }] as never);
    prismaMock.integrationFormDraft.create.mockResolvedValue({ id: "d1" } as never);
    const { id, secret } = await createDraft("c1", new Date("2026-12-13T10:00:00Z"));
    expect(id).toBe("d1");
    const data = prismaMock.integrationFormDraft.create.mock.calls[0][0].data as Record<string, unknown>;
    expect(data.secretHash).toBe(sha(secret));
    expect(data.eventId).toBe("e1");
    expect(JSON.stringify(data)).not.toContain(secret);
  });

  it("mise à jour : secret faux ou brouillon envoyé ⇒ 404 ; l'étape ne recule jamais", async () => {
    prismaMock.integrationFormDraft.findUnique.mockResolvedValue({ id: "d1", churchId: "c1", secretHash: sha("ok"), step: 3, submittedAt: null, anonymizedAt: null } as never);
    await expect(updateDraft({ id: "d1", secret: "faux", step: 4, answers: {} })).rejects.toMatchObject({ statusCode: 404 });
    await updateDraft({ id: "d1", secret: "ok", step: 2, answers: { firstName: "Paul" } });
    expect(prismaMock.integrationFormDraft.update.mock.calls[0][0].data).toMatchObject({ step: 3, answers: { firstName: "Paul" } });
    prismaMock.integrationFormDraft.findUnique.mockResolvedValue({ id: "d1", churchId: "c1", secretHash: sha("ok"), step: 5, submittedAt: new Date(), anonymizedAt: null } as never);
    await expect(updateDraft({ id: "d1", secret: "ok", step: 5, answers: {} })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("purge : brouillons non envoyés de plus de 7 jours, réponses effacées", async () => {
    prismaMock.integrationFormDraft.updateMany.mockResolvedValue({ count: 2 } as never);
    const now = new Date("2026-12-20T03:00:00Z");
    expect(await purgeDrafts(now)).toBe(2);
    const args = prismaMock.integrationFormDraft.updateMany.mock.calls[0][0];
    expect(args.where).toMatchObject({ submittedAt: null, anonymizedAt: null, createdAt: { lt: new Date("2026-12-13T03:00:00Z") } });
    expect(args.data).toMatchObject({ anonymizedAt: now });
  });

  it("entonnoir : étape d'arrêt des formulaires jamais envoyés", async () => {
    prismaMock.integrationFormDraft.findMany.mockResolvedValue([
      { step: 1, submittedAt: null },
      { step: 3, submittedAt: null },
      { step: 3, submittedAt: null },
      { step: 5, submittedAt: new Date() },
    ] as never);
    expect(await draftFunnel("c1", new Date(0), new Date())).toEqual({ started: 4, submitted: 1, stoppedAt: [1, 0, 2, 0, 0] });
  });
});

describe("événement du jour", () => {
  it("bornes du jour de Paris (heure d'hiver)", () => {
    const { start, end } = parisDayBounds(new Date("2026-12-13T23:30:00Z"));
    expect(start.toISOString()).toBe("2026-12-13T23:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-14T23:00:00.000Z");
  });
  it("le dernier commencé, à défaut le premier à venir", () => {
    const events = [
      { id: "a", title: "Culte 1", date: new Date("2026-12-13T08:00:00Z") },
      { id: "b", title: "Culte 2", date: new Date("2026-12-13T11:00:00Z") },
    ];
    expect(pickWelcomeEvent(events, new Date("2026-12-13T12:00:00Z"))?.id).toBe("b");
    expect(pickWelcomeEvent(events, new Date("2026-12-13T09:00:00Z"))?.id).toBe("a");
    expect(pickWelcomeEvent(events, new Date("2026-12-13T07:00:00Z"))?.id).toBe("a");
    expect(pickWelcomeEvent([], new Date())).toBeNull();
  });
});

describe("comptage dans le compte rendu", () => {
  it("fusion clé par clé dans la section Intégration existante", async () => {
    prismaMock.event.findUnique.mockResolvedValue({ id: "e1", churchId: "c1", reportEnabled: true } as never);
    prismaMock.eventReport.create.mockResolvedValue({ id: "r1" } as never);
    prismaMock.eventReport.findUniqueOrThrow.mockResolvedValue({ id: "r1" } as never);
    prismaMock.$queryRaw.mockResolvedValue([] as never);
    prismaMock.eventReportSection.findMany.mockResolvedValue([{ id: "s1", label: "Intégration", stats: { hommes: 2, femmes: 1 }, position: 0 }] as never);
    await setIntegrationCount({ eventId: "e1", churchId: "c1", key: "femmes", value: 4, userId: "u1" });
    expect(prismaMock.eventReportSection.update.mock.calls[0][0].data).toEqual({ stats: { hommes: 2, femmes: 4 } });
  });
  it("crée la section si elle manque ; refuse un événement d'une autre église ou sans compte rendu", async () => {
    prismaMock.event.findUnique.mockResolvedValue({ id: "e1", churchId: "c1", reportEnabled: true } as never);
    prismaMock.eventReport.create.mockResolvedValue({ id: "r1" } as never);
    prismaMock.eventReport.findUniqueOrThrow.mockResolvedValue({ id: "r1" } as never);
    prismaMock.$queryRaw.mockResolvedValue([] as never);
    prismaMock.eventReportSection.findMany.mockResolvedValue([{ id: "s0", label: "Accueil", stats: null, position: 0 }] as never);
    prismaMock.department.findFirst.mockResolvedValue({ id: "dep", name: "Intégration" } as never);
    await setIntegrationCount({ eventId: "e1", churchId: "c1", key: "hommes", value: 3, userId: "u1" });
    expect(prismaMock.eventReportSection.create.mock.calls[0][0].data).toMatchObject({ label: "Intégration", departmentId: "dep", position: 1, stats: { hommes: 3 } });
    await expect(setIntegrationCount({ eventId: "e1", churchId: "autre", key: "hommes", value: 3, userId: "u1" })).rejects.toMatchObject({ statusCode: 404 });
    prismaMock.event.findUnique.mockResolvedValue({ id: "e1", churchId: "c1", reportEnabled: false } as never);
    await expect(setIntegrationCount({ eventId: "e1", churchId: "c1", key: "hommes", value: 3, userId: "u1" })).rejects.toMatchObject({ statusCode: 400 });
  });
});
