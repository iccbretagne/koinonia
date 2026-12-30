import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";
import { createAdminSession } from "@/__mocks__/auth";

const mockRequirePermission = vi.fn();
const mockResolveChurchId = vi.fn().mockResolvedValue("church-1");
vi.mock("@/lib/auth", () => ({
  requirePermission: (...args: unknown[]) => mockRequirePermission(...args),
  requireChurchPermission: (...args: unknown[]) => mockRequirePermission(...args),
  resolveChurchId: (...args: unknown[]) => mockResolveChurchId(...args),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: prismaMock,
}));

vi.mock("@/lib/audit", () => ({
  logAudit: vi.fn().mockResolvedValue(undefined),
}));

const { GET, POST, PATCH } = await import("../route");

describe("GET /api/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue(createAdminSession());
  });

  it("returns all events", async () => {
    const events = [
      {
        id: "evt-1",
        title: "Culte",
        type: "CULTE",
        date: new Date("2026-03-08"),
        churchId: "church-1",
        church: { id: "church-1", name: "ICC Rennes" },
        eventDepts: [],
      },
    ];
    prismaMock.event.findMany.mockResolvedValue(events);

    const request = new Request("http://localhost/api/events?churchId=church-1");
    const res = await GET(request);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveLength(1);
    expect(body[0].title).toBe("Culte");
  });

  it("filters by churchId", async () => {
    prismaMock.event.findMany.mockResolvedValue([]);

    const request = new Request("http://localhost/api/events?churchId=church-1");
    await GET(request);

    expect(prismaMock.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { churchId: "church-1" },
      })
    );
  });

  it("returns 401 when not authenticated", async () => {
    mockRequirePermission.mockRejectedValue(new Error("UNAUTHORIZED"));

    const request = new Request("http://localhost/api/events?churchId=church-1");
    const res = await GET(request);

    expect(res.status).toBe(401);
  });
});

describe("POST /api/events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue(createAdminSession());
  });

  it("creates a single event", async () => {
    const created = {
      id: "evt-new",
      title: "Culte du dimanche",
      type: "CULTE",
      date: new Date("2026-03-15"),
      churchId: "church-1",
      church: { id: "church-1", name: "ICC Rennes" },
      eventDepts: [],
    };
    prismaMock.event.create.mockResolvedValue(created);

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte du dimanche",
        type: "CULTE",
        date: "2026-03-15",
        churchId: "church-1",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.title).toBe("Culte du dimanche");
  });

  it("calcule l'échéance de planning à partir d'un décalage en heures", async () => {
    prismaMock.event.create.mockResolvedValue({ id: "evt-new", eventDepts: [] });

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte du dimanche",
        type: "CULTE",
        date: "2026-03-15T10:00:00.000Z",
        churchId: "church-1",
        deadlineOffset: "24h",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    const data = prismaMock.event.create.mock.calls[0][0].data as { planningDeadline: Date };
    expect(data.planningDeadline.toISOString()).toBe("2026-03-14T10:00:00.000Z");
  });

  it("creates recurring events", async () => {
    const parent = {
      id: "evt-parent",
      title: "Culte",
      type: "CULTE",
      date: new Date("2026-03-01"),
      churchId: "church-1",
      isRecurrenceParent: true,
      church: { id: "church-1", name: "ICC Rennes" },
      eventDepts: [],
    };

    // $transaction calls the callback with prismaMock
    prismaMock.event.create.mockResolvedValue(parent);
    prismaMock.event.findUnique.mockResolvedValue(parent);

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "2026-03-01",
        churchId: "church-1",
        recurrenceRule: "weekly",
        recurrenceEnd: "2026-03-22",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.childrenCreated).toBe(3); // March 8, 15, 22
  });

  it("série avec délai : chaque occurrence a son échéance, même si l'écran envoie aussi la date calculée", async () => {
    const parent = { id: "evt-parent", church: { id: "church-1", name: "ICC Rennes" }, eventDepts: [] };
    prismaMock.event.create.mockResolvedValue(parent);
    prismaMock.event.findUnique.mockResolvedValue(parent);

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "2027-01-10T10:00:00.000Z",
        churchId: "church-1",
        // L'écran envoie le délai choisi ET l'échéance qu'il en a calculée pour la première date.
        deadlineOffset: "2d",
        planningDeadline: "2027-01-08T10:00:00.000Z",
        recurrenceRule: "weekly",
        recurrenceEnd: "2027-01-24T23:00:00.000Z",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    const deadlines = prismaMock.event.create.mock.calls.map(
      (c) => (c[0].data as { planningDeadline: Date }).planningDeadline.toISOString()
    );
    expect(deadlines).toEqual([
      "2027-01-08T10:00:00.000Z",
      "2027-01-15T10:00:00.000Z",
      "2027-01-22T10:00:00.000Z",
    ]);
  });

  it("série sans délai : la date limite fixe vaut pour toutes les occurrences", async () => {
    const parent = { id: "evt-parent", church: { id: "church-1", name: "ICC Rennes" }, eventDepts: [] };
    prismaMock.event.create.mockResolvedValue(parent);
    prismaMock.event.findUnique.mockResolvedValue(parent);

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "2027-01-10T10:00:00.000Z",
        churchId: "church-1",
        planningDeadline: "2027-01-08T19:00:00.000Z",
        recurrenceRule: "weekly",
        recurrenceEnd: "2027-01-17T23:00:00.000Z",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    const deadlines = prismaMock.event.create.mock.calls.map(
      (c) => (c[0].data as { planningDeadline: Date }).planningDeadline.toISOString()
    );
    expect(deadlines).toEqual(["2027-01-08T19:00:00.000Z", "2027-01-08T19:00:00.000Z"]);
  });

  it("returns 400 for missing required fields", async () => {
    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({ title: "Missing fields" }),
    });
    const res = await POST(request);

    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid date (DoS prevention)", async () => {
    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "not-a-date",
        churchId: "church-1",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(400);
  });

  it("returns 400 for invalid recurrenceEnd (DoS prevention)", async () => {
    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "2026-03-01",
        churchId: "church-1",
        recurrenceRule: "weekly",
        recurrenceEnd: "not-a-date",
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(400);
  });

  it("caps recurring events at MAX_RECURRENCE_OCCURRENCES (no infinite loop)", async () => {
    const parent = { id: "evt-parent", title: "Culte", type: "CULTE", date: new Date(), churchId: "church-1" };
    prismaMock.event.create.mockResolvedValue(parent);
    prismaMock.event.findUnique.mockResolvedValue({ ...parent, church: { id: "church-1", name: "ICC Rennes" }, eventDepts: [] });

    const request = new Request("http://localhost/api/events", {
      method: "POST",
      body: JSON.stringify({
        title: "Culte",
        type: "CULTE",
        date: "2020-01-05",
        churchId: "church-1",
        recurrenceRule: "weekly",
        recurrenceEnd: "2100-01-01", // 4000+ semaines sans plafond
      }),
    });
    const res = await POST(request);

    expect(res.status).toBe(201);
    // 1 parent + max 104 enfants
    expect(prismaMock.event.create.mock.calls.length).toBeLessThanOrEqual(105);
    const body = await res.json();
    expect(body.recurrenceTruncated).toBe(true);
    expect(body.maxOccurrences).toBe(104);
  });
});

describe("PATCH /api/events (bulk)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockRequirePermission.mockResolvedValue(createAdminSession());
  });

  it("deletes events in bulk", async () => {
    prismaMock.eventDepartment.findMany.mockResolvedValue([]);
    prismaMock.planning.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.eventDepartment.deleteMany.mockResolvedValue({ count: 0 });
    prismaMock.event.deleteMany.mockResolvedValue({ count: 2 });

    const request = new Request("http://localhost/api/events", {
      method: "PATCH",
      body: JSON.stringify({ ids: ["evt-1", "evt-2"], action: "delete" }),
    });
    const res = await PATCH(request);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.deleted).toBe(2);
  });

  it("updates events in bulk", async () => {
    prismaMock.event.updateMany.mockResolvedValue({ count: 1 });

    const request = new Request("http://localhost/api/events", {
      method: "PATCH",
      body: JSON.stringify({
        ids: ["evt-1"],
        action: "update",
        data: { title: "Nouveau titre" },
      }),
    });
    const res = await PATCH(request);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.updated).toBe(1);
  });
});
