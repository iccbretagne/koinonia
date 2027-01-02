/**
 * Tests — actions confirmées des assistants IA (spec 081, lot 2) : aperçu sans écriture,
 * confirmation unique, droits revérifiés, journalisation « via l'assistant IA ».
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { viewerFor } from "../../assistant/__tests__/viewers";

const planning = {
  listLinkedMemberIds: vi.fn(),
  findWithdrawableServicesForAbsence: vi.fn(),
  declareAbsence: vi.fn(),
  listMemberAvailability: vi.fn(),
  saveResponses: vi.fn(),
};
vi.mock("@/modules/planning", () => planning);
const mcp = { createConfirmation: vi.fn(), consumeConfirmation: vi.fn(), publicOrigin: () => "https://koinonia.test" };
vi.mock("@/modules/mcp", () => mcp);
const logAudit = vi.fn();
vi.mock("@/lib/audit", () => ({ logAudit: (...a: unknown[]) => logAudit(...a) }));

// Le catalogue charge aussi les actions de planning (lot 3) : leurs dépendances serveur sont simulées.
vi.mock("@/lib/auth", () => ({ hasChurchPermission: vi.fn(), requireDepartmentAccess: vi.fn(), getUserDepartmentScope: vi.fn() }));
vi.mock("@/lib/prisma", () => ({ prisma: {} }));
vi.mock("@/app/api/events/[eventId]/departments/[deptId]/planning/_core", () => ({ savePlanning: vi.fn() }));
vi.mock("@/app/api/events/[eventId]/duplicate-planning/_core", () => ({ duplicatePlanning: vi.fn() }));
vi.mock("@/app/api/departments/[departmentId]/notices/_core", () => ({ saveNotice: vi.fn() }));

const actions = await import("../_actions");
const { ApiError } = await import("@/lib/api-utils");

const ctx = {
  session: { user: { id: "u1" } } as never,
  churchId: "c1",
  viewer: viewerFor("STAR", { predicates: ["linkedStar"] }),
  grantId: "g1",
};
const FUTURE = "2099-03-14";

beforeEach(() => {
  vi.clearAllMocks();
  planning.listLinkedMemberIds.mockResolvedValue(["m1"]);
  planning.findWithdrawableServicesForAbsence.mockResolvedValue([]);
  mcp.createConfirmation.mockResolvedValue({ token: "kmx_tok", expiresAt: new Date("2099-03-01T10:05:00Z") });
});

describe("outils proposés", () => {
  it("seulement avec la portée write et une fiche STAR liée", () => {
    expect(actions.actionsFor(ctx.viewer, false)).toEqual([]);
    expect(actions.actionsFor(viewerFor("STAR"), true)).toEqual([]);
    // STAR : ses deux actions personnelles, aucune action de planning.
    expect(actions.actionsFor(ctx.viewer, true).map((a) => a.name)).toEqual([
      "declare_unavailability_preview",
      "declare_unavailability_confirm",
      "answer_service_preview",
      "answer_service_confirm",
    ]);
    // Resp. département avec fiche liée : les siennes et celles de la grille.
    const head = viewerFor("DEPARTMENT_HEAD", { predicates: ["linkedStar"] });
    expect(actions.actionsFor(head, true).map((a) => a.name)).toEqual(expect.arrayContaining(["answer_service_confirm", "fill_planning_confirm", "planning_candidates"]));
  });
});

describe("déclarer une absence", () => {
  it("aperçu : rien d'enregistré, services quittés annoncés, jeton lié à la connexion", async () => {
    planning.findWithdrawableServicesForAbsence.mockResolvedValue([
      { eventId: "e1", title: "Culte", date: new Date("2099-03-15T09:00:00Z"), departmentId: "d1", departmentName: "Son" },
    ]);
    const out = await actions.previewUnavailability({ startDate: FUTURE, endDate: "2099-03-16" }, ctx);
    expect(planning.declareAbsence).not.toHaveBeenCalled();
    expect(out.text).toContain("Aperçu — rien n'est encore enregistré.");
    expect(out.text).toContain("Culte (Son)");
    expect(out.text).toContain("Jeton : kmx_tok");
    expect(mcp.createConfirmation).toHaveBeenCalledWith("g1", "declare_unavailability", {
      memberId: "m1",
      startDate: FUTURE,
      endDate: "2099-03-16",
      reason: null,
    });
  });

  it("aperçu refusé : pas de fiche liée, dates inversées, période passée — aucun jeton", async () => {
    planning.listLinkedMemberIds.mockResolvedValueOnce([]);
    expect((await actions.previewUnavailability({ startDate: FUTURE, endDate: FUTURE }, ctx)).structured.done).toBe(false);
    expect((await actions.previewUnavailability({ startDate: FUTURE, endDate: "2099-03-01" }, ctx)).text).toContain("précède");
    expect((await actions.previewUnavailability({ startDate: "2020-01-01", endDate: "2020-01-02" }, ctx)).text).toContain("passée");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("confirmation : exécute le résumé figé par le service de l'application, journalisé via mcp", async () => {
    mcp.consumeConfirmation.mockResolvedValue({ memberId: "m1", startDate: FUTURE, endDate: FUTURE, reason: "Congés" });
    planning.declareAbsence.mockResolvedValue({ id: "a1" });
    const out = await actions.confirmUnavailability({ confirmation: "kmx_tok" }, ctx);
    expect(mcp.consumeConfirmation).toHaveBeenCalledWith("g1", "declare_unavailability", "kmx_tok");
    expect(planning.declareAbsence).toHaveBeenCalledWith(
      expect.objectContaining({ churchId: "c1", memberId: "m1", createdById: "u1", allDepartments: true, reason: "Congés", startDate: new Date(`${FUTURE}T00:00:00.000Z`) })
    );
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ entityType: "Absence", entityId: "a1", details: expect.objectContaining({ via: "mcp" }) }));
    expect(out.structured.done).toBe(true);
  });

  it("confirmation rejouée ou expirée : rien n'est fait", async () => {
    mcp.consumeConfirmation.mockResolvedValue(null);
    const out = await actions.confirmUnavailability({ confirmation: "kmx_tok" }, ctx);
    expect(out.text).toContain("expirée");
    expect(planning.declareAbsence).not.toHaveBeenCalled();
    expect(logAudit).not.toHaveBeenCalled();
  });

  it("droits revérifiés : fiche déliée entre l'aperçu et la confirmation ⇒ refus", async () => {
    mcp.consumeConfirmation.mockResolvedValue({ memberId: "m1", startDate: FUTURE, endDate: FUTURE, reason: null });
    planning.listLinkedMemberIds.mockResolvedValue(["m2"]);
    await actions.confirmUnavailability({ confirmation: "kmx_tok" }, ctx);
    expect(planning.declareAbsence).not.toHaveBeenCalled();
  });
});

describe("répondre à une demande de disponibilité", () => {
  const month = { month: new Date("2099-03-01T00:00:00.000Z"), open: true, closesAt: null };
  const event = (over: Record<string, unknown> = {}) => ({
    id: "e1",
    title: "Culte",
    date: new Date("2099-03-14T09:00:00Z"),
    departments: [{ departmentId: "d1", name: "Son" }],
    plannedIn: [],
    ...over,
  });

  it("aperçu : événements du jour, désistement annoncé, rien d'enregistré", async () => {
    planning.listMemberAvailability.mockResolvedValue({
      months: [month],
      events: [event({ plannedIn: [{ departmentId: "d1", departmentName: "Son", withdrawable: true }] }), event({ id: "e2", date: new Date("2099-03-21T09:00:00Z") })],
    });
    const out = await actions.previewServiceAnswer({ day: FUTURE, answer: "UNAVAILABLE" }, ctx);
    expect(out.text).toContain("« Pas disponible »");
    expect(out.text).toContain("vaut désistement");
    expect(planning.saveResponses).not.toHaveBeenCalled();
    expect(mcp.createConfirmation).toHaveBeenCalledWith("g1", "answer_service", { memberId: "m1", answer: "UNAVAILABLE", eventIds: ["e1"] });
  });

  it("aperçu refusé : mois pas encore demandé ou aucun événement ce jour-là", async () => {
    planning.listMemberAvailability.mockResolvedValue({ months: [], events: [event()] });
    expect((await actions.previewServiceAnswer({ day: FUTURE, answer: "AVAILABLE" }, ctx)).text).toContain("pas encore demandées");
    planning.listMemberAvailability.mockResolvedValue({ months: [month], events: [] });
    expect((await actions.previewServiceAnswer({ day: FUTURE, answer: "AVAILABLE" }, ctx)).text).toContain("Aucun événement");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("confirmation : réponses enregistrées par le service de l'application, journalisées via mcp", async () => {
    mcp.consumeConfirmation.mockResolvedValue({ memberId: "m1", answer: "AVAILABLE", eventIds: ["e1"] });
    planning.saveResponses.mockResolvedValue({ updated: 1, alerts: 0, withdrawals: 0 });
    const out = await actions.confirmServiceAnswer({ confirmation: "kmx_tok" }, ctx);
    expect(planning.saveResponses).toHaveBeenCalledWith({ memberId: "m1", churchId: "c1", answers: [{ eventId: "e1", answer: "AVAILABLE" }], actorId: "u1" });
    expect(logAudit).toHaveBeenCalledWith(expect.objectContaining({ details: expect.objectContaining({ via: "mcp", answer: "AVAILABLE" }) }));
    expect(out.text).toContain("« Disponible » enregistrée");
  });

  it("événement passé entre-temps : message métier, rien de journalisé", async () => {
    mcp.consumeConfirmation.mockResolvedValue({ memberId: "m1", answer: "AVAILABLE", eventIds: ["e1"] });
    planning.saveResponses.mockRejectedValue(new ApiError(400, "Cet événement est déjà passé"));
    const out = await actions.confirmServiceAnswer({ confirmation: "kmx_tok" }, ctx);
    expect(out.text).toBe("Cet événement est déjà passé");
    expect(logAudit).not.toHaveBeenCalled();
  });
});

describe("préparer une demande", () => {
  it("lien prérempli vers le formulaire, rien d'enregistré ni de confirmation", async () => {
    const out = await actions.draftRequest({ type: "visuel", titre: "Affiche Noël", texte: "Format A3", date: "2099-12-01" });
    expect(out.structured.link).toBe("https://koinonia.test/demandes/nouvelle?type=visuel&titre=Affiche+No%C3%ABl&texte=Format+A3&date=2099-12-01");
    expect(out.text).toContain("rien n'est encore envoyé");
    expect(mcp.createConfirmation).not.toHaveBeenCalled();
  });

  it("proposé seulement à qui ouvre le formulaire (members:view)", () => {
    expect(actions.canDraftRequest(viewerFor("STAR"))).toBe(false);
    expect(actions.canDraftRequest(viewerFor("DEPARTMENT_HEAD"))).toBe(true);
  });
});

describe("libellés des actions (instructions du serveur)", () => {
  it("annonce comme destructive toute confirmation qui n'est pas un simple ajout", () => {
    const destructive = (name: string) => actions.isDestructive(actions.MCP_ACTIONS.find((a) => a.name === name)!);
    for (const name of ["fill_planning_confirm", "purge_ticketing_test_bookings_confirm", "cancel_ticketing_booking_confirm", "publish_portal_confirm"]) {
      expect(destructive(name), name).toBe(true);
    }
    for (const name of ["fill_planning_preview", "declare_unavailability_confirm", "create_events_confirm"]) {
      expect(destructive(name), name).toBe(false);
    }
  });

  it("chaque action confirmée du catalogue a un libellé, et aucun libellé n'est orphelin", async () => {
    const { ACTION_LABELS } = await import("../_actions/labels");
    const registered = new Set(actions.MCP_ACTIONS.filter((a) => a.kind !== "read").map((a) => a.action));
    for (const action of registered) expect(ACTION_LABELS[action], action).toBeTruthy();
    for (const action of Object.keys(ACTION_LABELS)) expect(registered.has(action), action).toBe(true);
    for (const action of ["upload_ticketing_ticket_image", "edit_ticketing_ticket_visual", "unpublish_ticketing_ticket_visual"]) {
      expect(registered.has(action), action).toBe(true);
    }
  });
});
