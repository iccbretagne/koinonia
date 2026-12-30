/**
 * Fiche d'événement ouverte par « Série » (`?serie=1`) : la première date d'une série
 * (`isRecurrenceParent`) est une date comme les autres, comptée dans la série, et la portée
 * « Cet événement et les suivants » est présélectionnée. Sans le paramètre : portée d'un seul
 * événement, comme avant.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import type { ReactElement } from "react";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/auth", () => ({ requireAuth: vi.fn(), requireChurchPermission: vi.fn() }));
vi.mock("next/navigation", () => ({ notFound: vi.fn() }));

const EventDetailPage = (await import("../page")).default;
const EventDetailClient = (await import("../EventDetailClient")).default;

const parent = {
  id: "evt-10",
  title: "Culte 1",
  type: "CULTE",
  date: new Date("2027-01-10T09:30:00Z"),
  churchId: "church-1",
  isRecurrenceParent: true,
  seriesId: null,
  allowAnnouncements: false,
  trackedForDiscipleship: false,
  reportEnabled: false,
  statsEnabled: false,
  welcomeDutyEnabled: false,
  church: { id: "church-1", name: "ICC Rennes" },
  eventDepts: [],
};

/** Trouve l'élément EventDetailClient dans l'arbre renvoyé par la page serveur. */
function findClient(node: unknown): ReactElement<Record<string, unknown>> | null {
  if (Array.isArray(node)) {
    for (const n of node) {
      const found = findClient(n);
      if (found) return found;
    }
    return null;
  }
  if (node && typeof node === "object" && "props" in node) {
    const el = node as ReactElement<Record<string, unknown>>;
    if (el.type === EventDetailClient) return el;
    return findClient((el.props as { children?: unknown }).children);
  }
  return null;
}

describe("Fiche d'événement — réglage de la série", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.form.findMany.mockResolvedValue([]);
    prismaMock.department.findMany.mockResolvedValue([]);
    prismaMock.audioService.findUnique.mockResolvedValue(null);
    prismaMock.event.findUnique.mockResolvedValue(parent as never);
  });

  it("depuis la première date, « Série » compte cette date et les suivantes", async () => {
    prismaMock.event.findMany.mockResolvedValue([
      { date: new Date("2027-01-10T09:30:00Z") },
      { date: new Date("2027-01-17T09:30:00Z") },
      { date: new Date("2027-01-24T09:30:00Z") },
    ] as never);

    const page = await EventDetailPage({ params: Promise.resolve({ eventId: "evt-10" }), searchParams: Promise.resolve({ serie: "1" }) });
    const client = findClient(page);

    expect(prismaMock.event.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { OR: [{ id: "evt-10" }, { seriesId: "evt-10" }], date: { gte: parent.date } } })
    );
    expect(client?.props.seriesSummary).toEqual({
      count: 3,
      from: "2027-01-10T09:30:00.000Z",
      to: "2027-01-24T09:30:00.000Z",
    });
  });

  it("sans « Série », la fiche reste celle d'un seul événement", async () => {
    const page = await EventDetailPage({ params: Promise.resolve({ eventId: "evt-10" }), searchParams: Promise.resolve({}) });
    expect(findClient(page)?.props.seriesSummary).toBeNull();
    expect(prismaMock.event.findMany).not.toHaveBeenCalled();
  });
});
