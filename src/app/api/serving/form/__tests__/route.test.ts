import { beforeEach, describe, expect, it, vi } from "vitest";

const getServingForm = vi.fn();
const saveServingFormDraft = vi.fn();
const publishServingForm = vi.fn();
const discardServingFormDraft = vi.fn();
vi.mock("@/modules/serving", () => ({
  getServingForm: (...a: unknown[]) => getServingForm(...a),
  saveServingFormDraft: (...a: unknown[]) => saveServingFormDraft(...a),
  publishServingForm: (...a: unknown[]) => publishServingForm(...a),
  discardServingFormDraft: (...a: unknown[]) => discardServingFormDraft(...a),
}));
const requireServingManage = vi.fn();
const requireServingFormEdit = vi.fn();
vi.mock("@/modules/serving/auth", () => ({
  requireServingManage: (...a: unknown[]) => requireServingManage(...a),
  requireServingFormEdit: (...a: unknown[]) => requireServingFormEdit(...a),
}));
vi.mock("@/lib/rate-limit", () => ({ requireRateLimit: vi.fn(), RATE_LIMIT_MUTATION: { windowMs: 60_000, max: 30 } }));

const { GET, PUT, POST } = await import("../route");
/** Définition de forme valide (les règles structurelles relèvent du service, simulé ici). */
const DEFAULT_SERVING_FORM = {
  sections: [{ key: "s1", title: "Qui es-tu ?", questions: [{ key: "firstName", type: "SHORT_TEXT", label: "Prénom", required: true, role: "firstName" }] }],
  consent: { intro: "Ta fiche est lue par {eglise}." },
};

const url = "http://localhost/api/serving/form";
const put = (body: unknown) => PUT(new Request(url, { method: "PUT", body: JSON.stringify(body) }));
const post = (body: unknown) => POST(new Request(url, { method: "POST", body: JSON.stringify(body) }));

beforeEach(() => vi.clearAllMocks());

describe("/api/serving/form (spec 103)", () => {
  it("lecture : équipe PVS et administration de l'église visée ; Secrétaire 403", async () => {
    requireServingManage.mockRejectedValue(new Error("FORBIDDEN"));
    expect((await GET(new Request(`${url}?churchId=church-1`))).status).toBe(403);
    expect(requireServingManage).toHaveBeenCalledWith("church-1");
    expect(getServingForm).not.toHaveBeenCalled();

    requireServingManage.mockResolvedValue({ userId: "u" });
    getServingForm.mockResolvedValue({ canEdit: false });
    const res = await GET(new Request(`${url}?churchId=church-1`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ canEdit: false });
  });

  it("écriture refusée (403) à un membre du PVS qui n'en est ni responsable ni adjoint", async () => {
    requireServingFormEdit.mockRejectedValue(new Error("FORBIDDEN"));
    expect((await put({ churchId: "church-1", definition: DEFAULT_SERVING_FORM, baseRevision: 0 })).status).toBe(403);
    expect((await post({ churchId: "church-1", action: "publish", baseRevision: 0 })).status).toBe(403);
    expect(saveServingFormDraft).not.toHaveBeenCalled();
    expect(publishServingForm).not.toHaveBeenCalled();
  });

  it("corps invalide : 400 avant tout contrôle d'accès", async () => {
    expect((await put({ churchId: "church-1", definition: { sections: [] }, baseRevision: 0 })).status).toBe(400);
    expect((await post({ churchId: "church-1", action: "supprimer", baseRevision: 0 })).status).toBe(400);
    expect(requireServingFormEdit).not.toHaveBeenCalled();
  });

  it("enregistre, met en ligne et abandonne dans l'église visée", async () => {
    const actor = { userId: "u", churchId: "church-1" };
    requireServingFormEdit.mockResolvedValue(actor);
    saveServingFormDraft.mockResolvedValue({ revision: 1 });
    publishServingForm.mockResolvedValue({ versionId: "v1", number: 1, revision: 2 });
    discardServingFormDraft.mockResolvedValue({ revision: 3 });
    expect((await put({ churchId: "church-1", definition: DEFAULT_SERVING_FORM, baseRevision: 0 })).status).toBe(200);
    expect(saveServingFormDraft).toHaveBeenCalledWith(actor, DEFAULT_SERVING_FORM, 0);
    expect(await (await post({ churchId: "church-1", action: "publish", baseRevision: 1 })).json()).toEqual({ versionId: "v1", number: 1, revision: 2 });
    expect(await (await post({ churchId: "church-1", action: "discard", baseRevision: 2 })).json()).toEqual({ revision: 3 });
    expect(requireServingFormEdit).toHaveBeenCalledWith("church-1");
  });
});
