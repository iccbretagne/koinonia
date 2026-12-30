import { describe, expect, it } from "vitest";
import { memberSelectOptions } from "../member-options";

const members = [
  { id: "1", firstName: "Zoé", lastName: "Adjovi" },
  { id: "2", firstName: "Clarisse", lastName: "Mbemba" },
  { id: "3", firstName: "Élodie", lastName: "Kouassi" },
];

describe("memberSelectOptions", () => {
  it("trie par prénom puis nom, comme le libellé affiché", () => {
    expect(memberSelectOptions(members, "", null).map((o) => o.label)).toEqual([
      "Clarisse Mbemba",
      "Élodie Kouassi",
      "Zoé Adjovi",
    ]);
  });

  it("cherche par prénom ou nom, sans accents ni casse", () => {
    expect(memberSelectOptions(members, "elodie", null).map((o) => o.value)).toEqual(["3"]);
    expect(memberSelectOptions(members, "MBEM", null).map((o) => o.value)).toEqual(["2"]);
    expect(memberSelectOptions(members, "adjovi zo", null).map((o) => o.value)).toEqual(["1"]);
  });

  it("garde la fiche choisie même hors du filtre", () => {
    expect(memberSelectOptions(members, "elodie", "1").map((o) => o.value)).toEqual(["3", "1"]);
  });
});
