import { describe, expect, it } from "vitest";
import { bookCodeSchema, booksWithCode, normalizeBookCode } from "../schemas";

/** Codes-barres partagés (spec 097, décision du 2026-12-04) : données fictives. */
const books = [
  { id: "a", code: "9782000000011", title: "Tome 1" },
  { id: "b", code: "9782000000011", title: "Tome 2" },
  { id: "c", code: "9782000000028", title: "Autre" },
  { id: "d", code: null, title: "Sans code" },
];

describe("booksWithCode", () => {
  it("rend tous les livres qui portent le code, saisi avec espaces ou tirets", () => {
    expect(booksWithCode(books, "978-2000 000011").map((b) => b.id)).toEqual(["a", "b"]);
    expect(booksWithCode(books, "9782000000028").map((b) => b.id)).toEqual(["c"]);
  });

  it("exclut le livre en cours de modification, et ne rend rien sans code", () => {
    expect(booksWithCode(books, "9782000000011", "a").map((b) => b.id)).toEqual(["b"]);
    expect(booksWithCode(books, "  ")).toEqual([]);
    expect(booksWithCode(books, "0000")).toEqual([]);
  });

  it("compare comme le catalogue range les codes", () => {
    expect(normalizeBookCode(" 978-2 abc ")).toBe("9782ABC");
    expect(bookCodeSchema.parse(" 978-2 abc ")).toBe("9782ABC");
  });
});
