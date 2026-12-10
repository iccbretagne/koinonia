import { beforeEach, describe, expect, it, vi } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("next-auth", () => ({
  default: () => ({ auth: vi.fn(), handlers: {}, signIn: vi.fn(), signOut: vi.fn() }),
}));
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));

const { saveServingFormDraft, publishServingForm, discardServingFormDraft, resolveSubmissionVersion, FormChangedError, getServingForm } =
  await import("../form");
const { DEFAULT_SERVING_FORM } = await import("../default-form");
import type { ServingActor } from "../../auth";

const CHURCH = "church-1";

function actor(canEditForm: boolean, canManage = true): ServingActor {
  return {
    session: {} as ServingActor["session"],
    userId: "user-1",
    user: { isSuperAdmin: false, churchRoles: [] },
    churchId: CHURCH,
    canManage,
    canEditSettings: canManage,
    canEditForm,
    pvsDeptIds: ["pvs"],
    linkedMemberIds: [],
  };
}

const edited = structuredClone(DEFAULT_SERVING_FORM);
edited.sections[0].questions = edited.sections[0].questions.filter((q) => q.key !== "childrenCount");

function lockRow(row: Partial<{ draftRevision: number; draft: unknown; publishedVersionId: string | null }>) {
  prismaMock.$queryRaw.mockResolvedValue([{ id: "f1", draftRevision: 0, draft: null, publishedVersionId: null, ...row }]);
}

beforeEach(() => {
  vi.clearAllMocks();
  prismaMock.servingForm.upsert.mockResolvedValue({});
});

describe("brouillon du formulaire de candidature (spec 103)", () => {
  it("lecture réservée à l'équipe ; sans ligne, version 0 en ligne et aucun brouillon", async () => {
    await expect(getServingForm(actor(false, false))).rejects.toThrow("FORBIDDEN");
    prismaMock.servingForm.findUnique.mockResolvedValue(null);
    const view = await getServingForm(actor(false));
    expect(view).toMatchObject({ published: { ref: "0", number: 0 }, draft: null, revision: 0, canEdit: false });
    expect(view.published.definition).toEqual(DEFAULT_SERVING_FORM);
  });

  it("enregistre le brouillon (révision suivante) et journalise sans contenu", async () => {
    lockRow({ draftRevision: 3 });
    prismaMock.servingForm.update.mockResolvedValue({ draftRevision: 4 });
    await expect(saveServingFormDraft(actor(true), edited, 3)).resolves.toEqual({ revision: 4 });
    expect(prismaMock.servingForm.update.mock.calls[0][0].data.draft).toEqual(edited);
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ entityType: "ServingForm", details: expect.objectContaining({ action: "save-draft" }) }));
    expect(JSON.stringify(logAudit.mock.calls)).not.toContain("Prénom");
  });

  it("refuse une révision périmée (409) et une définition sans question d'identité (400)", async () => {
    lockRow({ draftRevision: 5 });
    await expect(saveServingFormDraft(actor(true), edited, 4)).rejects.toMatchObject({ statusCode: 409 });
    const broken = structuredClone(DEFAULT_SERVING_FORM);
    broken.sections[0].questions = broken.sections[0].questions.filter((q) => q.key !== "photo");
    await expect(saveServingFormDraft(actor(true), broken, 5)).rejects.toMatchObject({ statusCode: 400 });
  });

  it("un membre du PVS sans droit d'écriture ne modifie, ne publie ni n'abandonne rien", async () => {
    await expect(saveServingFormDraft(actor(false), edited, 0)).rejects.toThrow("FORBIDDEN");
    await expect(publishServingForm(actor(false), 0)).rejects.toThrow("FORBIDDEN");
    await expect(discardServingFormDraft(actor(false), 0)).rejects.toThrow("FORBIDDEN");
    expect(prismaMock.servingForm.update).not.toHaveBeenCalled();
  });

  it("mise en ligne : version suivante, ancienne marquée remplacée, brouillon vidé", async () => {
    const now = new Date("2026-12-10T10:00:00Z");
    lockRow({ draftRevision: 2, draft: JSON.stringify(edited), publishedVersionId: "v1" });
    prismaMock.servingFormVersion.findFirst.mockResolvedValue({ number: 1 });
    prismaMock.servingFormVersion.create.mockResolvedValue({ id: "v2" });
    prismaMock.servingForm.update.mockResolvedValue({ draftRevision: 3 });
    await expect(publishServingForm(actor(true), 2, now)).resolves.toEqual({ versionId: "v2", number: 2, revision: 3 });
    expect(prismaMock.servingFormVersion.create.mock.calls[0][0].data).toMatchObject({ churchId: CHURCH, number: 2, definition: edited });
    expect(prismaMock.servingFormVersion.update).toHaveBeenCalledWith({ where: { id: "v1" }, data: { supersededAt: now } });
    expect(prismaMock.servingForm.update.mock.calls[0][0].data).toMatchObject({ publishedVersionId: "v2", draftUpdatedAt: null });
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ action: "publish", version: 2 }) }));
  });

  it("rien à mettre en ligne ni à abandonner sans brouillon (409)", async () => {
    lockRow({ draftRevision: 1, draft: null });
    await expect(publishServingForm(actor(true), 1)).rejects.toMatchObject({ statusCode: 409 });
    await expect(discardServingFormDraft(actor(true), 1)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("abandon : brouillon vidé, version en ligne intacte", async () => {
    lockRow({ draftRevision: 1, draft: edited, publishedVersionId: "v1" });
    prismaMock.servingForm.update.mockResolvedValue({ draftRevision: 2 });
    await expect(discardServingFormDraft(actor(true), 1)).resolves.toEqual({ revision: 2 });
    expect(prismaMock.servingForm.update.mock.calls[0][0].data.publishedVersionId).toBeUndefined();
  });

  it("chaque église a son formulaire : toutes les écritures visent l'église de l'appelant", async () => {
    lockRow({ draftRevision: 0 });
    prismaMock.servingForm.update.mockResolvedValue({ draftRevision: 1 });
    await saveServingFormDraft(actor(true), edited, 0);
    expect(prismaMock.servingForm.upsert.mock.calls[0][0].where).toEqual({ churchId: CHURCH });
    expect(prismaMock.servingForm.update.mock.calls[0][0].where).toEqual({ churchId: CHURCH });
  });
});

describe("resolveSubmissionVersion : candidat en cours pendant une mise en ligne", () => {
  const now = new Date("2026-12-10T12:00:00Z");
  const online = (v: { id: string; number: number } | null) =>
    prismaMock.servingForm.findUnique.mockResolvedValue(
      v ? { publishedVersion: { ...v, definition: edited, publishedAt: new Date("2026-12-10T08:00:00Z") } } : null
    );

  it("version vue = version en ligne : acceptée", async () => {
    online(null);
    await expect(resolveSubmissionVersion(CHURCH, "0", now)).resolves.toEqual({ versionId: null, definition: DEFAULT_SERVING_FORM });
    online({ id: "v2", number: 2 });
    await expect(resolveSubmissionVersion(CHURCH, "v2", now)).resolves.toMatchObject({ versionId: "v2" });
  });

  it("version remplacée depuis moins de 24 h : acceptée et rattachée à ce qu'il a vu", async () => {
    online({ id: "v2", number: 2 });
    prismaMock.servingFormVersion.findFirst.mockResolvedValue({ id: "v1", definition: DEFAULT_SERVING_FORM, supersededAt: new Date("2026-12-10T08:00:00Z") });
    await expect(resolveSubmissionVersion(CHURCH, "v1", now)).resolves.toMatchObject({ versionId: "v1" });
    online({ id: "v1", number: 1 });
    prismaMock.servingFormVersion.findUnique.mockResolvedValue({ publishedAt: new Date("2026-12-10T08:00:00Z") });
    await expect(resolveSubmissionVersion(CHURCH, "0", now)).resolves.toEqual({ versionId: null, definition: DEFAULT_SERVING_FORM });
  });

  it("au-delà de 24 h, ou version d'une autre église : nouveau formulaire à remplir (FormChangedError)", async () => {
    online({ id: "v2", number: 2 });
    prismaMock.servingFormVersion.findFirst.mockResolvedValue({ id: "v1", definition: DEFAULT_SERVING_FORM, supersededAt: new Date("2026-12-08T08:00:00Z") });
    await expect(resolveSubmissionVersion(CHURCH, "v1", now)).rejects.toBeInstanceOf(FormChangedError);
    prismaMock.servingFormVersion.findFirst.mockResolvedValue(null);
    const err = await resolveSubmissionVersion(CHURCH, "v-autre", now).catch((e) => e);
    expect(err).toBeInstanceOf(FormChangedError);
    expect(err.current).toMatchObject({ ref: "v2", number: 2 });
  });
});
