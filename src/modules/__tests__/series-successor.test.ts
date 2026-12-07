import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

const { promoteSeriesSuccessors, deleteEvents, planningBus } = await import("@/modules/planning");
type TxClient = Parameters<typeof promoteSeriesSuccessors>[0];
const tx = prismaMock as unknown as TxClient;

/** findMany : 1er appel = parents parmi les événements qui partent, 2e = occurrences restantes. */
function series(parents: { id: string; recurrenceRule: string | null }[], remaining: { id: string }[]) {
  prismaMock.event.findMany.mockImplementation(((args: { where: { isRecurrenceParent?: boolean; seriesId?: string } }) =>
    Promise.resolve(args.where.isRecurrenceParent ? parents : args.where.seriesId ? remaining : [])) as never);
}

describe("une série garde toujours un parent existant (issue #849)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    planningBus.clear();
    prismaMock.eventDepartment.findMany.mockResolvedValue([]);
    prismaMock.planning.findMany.mockResolvedValue([]);
  });

  it("parent qui part : la prochaine occurrence devient parent, les autres s'y rattachent", async () => {
    series([{ id: "p", recurrenceRule: "WEEKLY" }], [{ id: "c1" }, { id: "c2" }, { id: "c3" }]);
    await promoteSeriesSuccessors(tx, ["p"]);
    const remainingQuery = prismaMock.event.findMany.mock.calls.find((c) => c[0].where.seriesId)![0];
    expect(remainingQuery.where).toEqual({ seriesId: "p", id: { notIn: ["p"] } });
    expect(remainingQuery.orderBy).toEqual([{ date: "asc" }, { id: "asc" }]);
    expect(prismaMock.event.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { seriesId: null, isRecurrenceParent: true, recurrenceRule: "WEEKLY" } });
    expect(prismaMock.event.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["c2", "c3"] } }, data: { seriesId: "c1" } });
  });

  it("une seule occurrence restante devient indépendante", async () => {
    series([{ id: "p", recurrenceRule: "WEEKLY" }], [{ id: "c1" }]);
    await promoteSeriesSuccessors(tx, ["p"]);
    expect(prismaMock.event.update).toHaveBeenCalledWith({ where: { id: "c1" }, data: { seriesId: null, recurrenceRule: null, isRecurrenceParent: false } });
    expect(prismaMock.event.updateMany).not.toHaveBeenCalled();
  });

  it("série supprimée en entier, ou occurrence qui n'est pas le parent : rien à rattacher", async () => {
    series([{ id: "p", recurrenceRule: "WEEKLY" }], []);
    await promoteSeriesSuccessors(tx, ["p", "c1", "c2"]);
    expect(prismaMock.event.update).not.toHaveBeenCalled();

    vi.clearAllMocks();
    series([], []);
    await promoteSeriesSuccessors(tx, ["c1"]);
    expect(prismaMock.event.findMany).toHaveBeenCalledTimes(1); // seulement la recherche des parents
    expect(prismaMock.event.update).not.toHaveBeenCalled();
  });

  it("supprimer le parent passe par la promotion, avant la suppression", async () => {
    series([{ id: "p", recurrenceRule: "MONTHLY" }], [{ id: "c1" }, { id: "c2" }]);
    await deleteEvents({ tx, churchId: "church-1", userId: "u1" }, ["p"]);
    const promoted = prismaMock.event.update.mock.invocationCallOrder[0];
    const deleted = prismaMock.event.deleteMany.mock.invocationCallOrder[0];
    expect(promoted).toBeLessThan(deleted);
    expect(prismaMock.event.updateMany).toHaveBeenCalledWith({ where: { id: { in: ["c2"] } }, data: { seriesId: "c1" } });
  });
});
