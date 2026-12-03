import { describe, it, expect } from "vitest";
import { bookCompleteness, isIsbn } from "../schemas";

const full = { code: "978-2-0000-0000-1", hasCover: true, author: "Auteur", publisher: null, description: "Résumé", price: 12, isPack: false };

describe("complétude des fiches (spec 097, lot 8a)", () => {
  it("reconnaît un ISBN-10 ou ISBN-13, tirets et espaces retirés", () => {
    expect(isIsbn("978-2-0000-0000-1")).toBe(true);
    expect(isIsbn("2 07 036822 X")).toBe(true);
    expect(isIsbn("LIB-0042")).toBe(false);
    expect(isIsbn(null)).toBe(false);
  });

  it("une fiche complète n'a aucun manque", () => {
    expect(bookCompleteness(full)).toEqual([]);
  });

  it("liste chaque manque, dans l'ordre des filtres", () => {
    expect(bookCompleteness({ code: "INT-1", hasCover: false, author: " ", publisher: null, description: null, price: 0, isPack: false })).toEqual(["isbn", "cover", "author", "description", "price"]);
    expect(bookCompleteness({ ...full, author: null, publisher: "Éditeur" })).toEqual([]);
  });

  it("un pack n'a ni ISBN ni auteur à renseigner", () => {
    expect(bookCompleteness({ ...full, code: null, author: null, isPack: true })).toEqual([]);
  });
});
