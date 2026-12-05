import { describe, expect, it } from "vitest";
import { bookFullTitle, bookInputSchema, bookMatches, bookVolumeLabel } from "../schemas";

const base = { code: null, title: "Le Livre", price: 10, minStock: 2, isPack: false };

describe("série et tome (lot 8e)", () => {
  it("libellé du tome : un numéro devient « Tome N », une édition reste telle quelle", () => {
    expect(bookVolumeLabel("2")).toBe("Tome 2");
    expect(bookVolumeLabel("AT+NT")).toBe("AT+NT");
    expect(bookVolumeLabel(" ")).toBeNull();
    expect(bookVolumeLabel(null)).toBeNull();
  });

  it("titre complet pour les textes", () => {
    expect(bookFullTitle({ title: "Héros", volume: "3" })).toBe("Héros — Tome 3");
    expect(bookFullTitle({ title: "Héros", volume: null })).toBe("Héros");
  });

  it("la recherche trouve par série, par tome, par titre sans accents, par auteur et par code", () => {
    const b = { title: "Les Héros de la foi", series: "Grandes vies", volume: "2", author: "Ann Martin", code: "9781234567897" };
    expect(bookMatches(b, "heros")).toBe(true);
    expect(bookMatches(b, "grandes vies")).toBe(true);
    expect(bookMatches(b, "tome 2")).toBe(true);
    expect(bookMatches(b, "heros tome 2")).toBe(true);
    expect(bookMatches(b, "tome 3")).toBe(false);
    expect(bookMatches({ ...b, volume: "12" }, "tome 1")).toBe(false);
    expect(bookMatches({ ...b, series: "Saga 2026", volume: "1" }, "saga tome 2")).toBe(false);
    expect(bookMatches({ ...b, volume: "AT+NT" }, "at+nt")).toBe(true);
    expect(bookMatches({ title: "Le tome perdu", volume: null }, "tome perdu")).toBe(true);
    expect(bookMatches(b, "martin")).toBe(true);
    expect(bookMatches(b, "978-1234567897")).toBe(true);
    expect(bookMatches(b, "4567")).toBe(true);
    expect(bookMatches(b, "")).toBe(true);
  });

  it("la fiche accepte série et tome, « Tome 2 » rangé « 2 »", () => {
    const parsed = bookInputSchema.parse({ ...base, series: " Grandes vies ", volume: "Tome 2" });
    expect(parsed.series).toBe("Grandes vies");
    expect(parsed.volume).toBe("2");
    expect(bookInputSchema.parse({ ...base, volume: "AT+NT" }).volume).toBe("AT+NT");
    expect(bookInputSchema.parse(base).volume).toBeNull();
    expect(bookInputSchema.safeParse({ ...base, volume: "x".repeat(21) }).success).toBe(false);
  });
});
