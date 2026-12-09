/**
 * Tests — paramétrage des choix obligatoires et conditions (spec 101) par l'écran d'administration
 * et l'assistant IA (même service) : contrôles de cohérence, obligation commune à un groupe,
 * suppression d'une option dont une autre dépend.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { createOption, updateOption, deleteOption } = await import("../services/events");

const row = (id: string, label: string, extra: Record<string, unknown> = {}) => ({
  id,
  label,
  scope: "PARTICIPANT",
  choiceGroup: null,
  required: false,
  dependsOn: null,
  ...extra,
});
const options = [
  row("classic", "Repas adulte classique", { choiceGroup: "Repas adulte" }),
  row("fish", "Repas adulte poisson", { choiceGroup: "Repas adulte" }),
  row("dessert", "Dessert", { required: true, dependsOn: ["classic", "fish"] }),
  row("shuttle", "Navette", { scope: "BOOKING" }),
];
const existing = (id: string) => ({ ...options.find((o) => o.id === id)!, eventId: "ev-1", type: "CHOICE", event: { id: "ev-1", churchId: "church-1" } });
/** findMany qui respecte le filtre de groupe (contrôle des groupes au choix unique). */
const rows = (list: typeof options) => (args: { where?: { choiceGroup?: string } }) =>
  Promise.resolve(args?.where?.choiceGroup ? list.filter((o) => o.choiceGroup === args.where!.choiceGroup) : list);
const input = { label: "Consommation", type: "CHOICE" as const, scope: "PARTICIPANT" as const, price: 0 };

describe("paramétrage des choix obligatoires (spec 101)", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.ticketingEvent.findUniqueOrThrow.mockResolvedValue({ churchId: "church-1" });
    prismaMock.ticketingOption.findMany.mockImplementation(rows(options) as never);
    prismaMock.ticketingOption.count.mockResolvedValue(4);
    prismaMock.ticketingOption.create.mockResolvedValue({ id: "conso", label: "Consommation" });
    prismaMock.ticketingOption.update.mockResolvedValue({ id: "dessert" });
    prismaMock.ticketingOption.updateMany.mockResolvedValue({ count: 2 });
    prismaMock.ticketingOption.delete.mockResolvedValue({});
    prismaMock.ticketingItem.findMany.mockResolvedValue([]);
    prismaMock.ticketingItem.count.mockResolvedValue(0);
    prismaMock.ticketingOnsiteSale.count.mockResolvedValue(0);
  });

  it("T24 : crée une option obligatoire et conditionnelle, règles enregistrées telles quelles", async () => {
    await createOption("ev-1", "org-1", { ...input, required: true, dependsOn: ["classic", "fish"] });
    expect(prismaMock.ticketingOption.create).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ required: true, dependsOn: ["classic", "fish"] }) })
    );
  });

  it("sans réglage : facultative et toujours proposée (rétrocompatible)", async () => {
    await createOption("ev-1", "org-1", input);
    expect(prismaMock.ticketingOption.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ required: false }) }));
  });

  it("refuse une condition inconnue, d'une autre portée, ou qui ferait une boucle — rien n'est écrit", async () => {
    await expect(createOption("ev-1", "org-1", { ...input, dependsOn: ["nope"] })).rejects.toThrow(/inconnue/);
    await expect(createOption("ev-1", "org-1", { ...input, dependsOn: ["shuttle"] })).rejects.toThrow(/toutes deux par participant/);
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("classic"));
    await expect(updateOption("ev-1", "classic", "org-1", { dependsOn: ["dessert"] })).rejects.toThrow(/boucle/);
    expect(prismaMock.ticketingOption.create).not.toHaveBeenCalled();
    expect(prismaMock.ticketingOption.update).not.toHaveBeenCalled();
  });

  it("T24 : modifier l'obligation et la condition d'une option", async () => {
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("dessert"));
    await updateOption("ev-1", "dessert", "org-1", { required: false, dependsOn: ["fish"] });
    expect(prismaMock.ticketingOption.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ required: false, dependsOn: ["fish"] }) })
    );
  });

  it("l'obligation d'un groupe est commune : rendre une option obligatoire rend tout le groupe obligatoire", async () => {
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("classic"));
    await updateOption("ev-1", "classic", "org-1", { required: true });
    expect(prismaMock.ticketingOption.updateMany).toHaveBeenCalledWith({ where: { eventId: "ev-1", choiceGroup: "Repas adulte" }, data: { required: true } });
  });

  it("une option qui rejoint un groupe en reprend l'obligation, sauf réglage explicite", async () => {
    const grouped = options.map((o) => (o.choiceGroup ? { ...o, required: true } : o));
    prismaMock.ticketingOption.findMany.mockImplementation(rows(grouped) as never);
    await createOption("ev-1", "org-1", { ...input, label: "Repas végétarien", choiceGroup: "Repas adulte" });
    expect(prismaMock.ticketingOption.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ required: true }) }));
    expect(prismaMock.ticketingOption.updateMany).not.toHaveBeenCalled();
  });

  it("refuse de rejoindre le groupe d'une option dont elle dépend", async () => {
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("dessert"));
    await expect(updateOption("ev-1", "dessert", "org-1", { choiceGroup: "Repas adulte" })).rejects.toThrow(/même groupe/);
  });

  it("supprimer une option dont une autre dépend : refusé tant que la condition existe", async () => {
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("fish"));
    prismaMock.ticketingOption.findMany.mockResolvedValue(options.filter((o) => o.id !== "fish"));
    await expect(deleteOption("ev-1", "fish", "org-1")).rejects.toThrow(/« Dessert » n'est proposée qu'avec cette option/);
    expect(prismaMock.ticketingOption.delete).not.toHaveBeenCalled();
  });

  it("une option déjà choisie se désactive seulement : la condition reste valide", async () => {
    prismaMock.ticketingOption.findUnique.mockResolvedValue(existing("fish"));
    prismaMock.ticketingItem.count.mockResolvedValue(3);
    expect(await deleteOption("ev-1", "fish", "org-1")).toEqual({ deleted: false });
  });
});
