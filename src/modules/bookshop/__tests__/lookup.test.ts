import { describe, it, expect, vi, beforeEach } from "vitest";
import { prismaMock } from "@/__mocks__/prisma";

vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/audit", () => ({ logAudit: vi.fn() }));

const { parseIsbn, lookupBook } = await import("../services/lookup");

describe("recherche de fiche (spec 097, lot 1)", () => {
  beforeEach(() => vi.clearAllMocks());

  it("normalise un ISBN et vérifie sa clé", () => {
    expect(parseIsbn("978-2-07-036822-8")).toBe("9782070368228");
    expect(parseIsbn("2-07-036822-x")).toBe("9782070368228");
    expect(parseIsbn("9782070368229")).toBeNull();
    expect(parseIsbn("Le Petit Prince")).toBeNull();
  });

  it("interroge d'abord la boutique de l'éditeur ; un fournisseur en erreur est ignoré", async () => {
    prismaMock.bookshopPublisherSite.findMany.mockResolvedValue([{ id: "s1", publisher: "Metanoia", url: "https://shop.example", engine: "shopify", active: true }] as never);
    const get = vi.fn(async (url: string) => {
      if (url.includes("suggest.json")) return { resources: { results: { products: [{ handle: "livre" }, { handle: "autre" }] } } };
      if (url.endsWith("/products/livre.json")) return { product: { title: "Livre", vendor: "Metanoia", variants: [{ barcode: "9782070368228", price: "12.50" }], image: { src: "https://cdn.example/c.jpg" } } };
      if (url.endsWith("/products/autre.json")) return { product: { title: "Autre", variants: [{ barcode: "9780000000002" }] } };
      if (url.includes("googleapis")) throw new Error("injoignable");
      return {};
    });
    const res = await lookupBook("c1", { q: "978-2-07-036822-8" }, get);
    expect(res).toEqual([expect.objectContaining({ source: "Metanoia", title: "Livre", isbn: "9782070368228", price: 12.5, coverUrl: "https://cdn.example/c.jpg" })]);
    expect(get.mock.calls.every(([u]) => u.startsWith("https://"))).toBe(true);
  });
});
