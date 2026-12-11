/**
 * Tests — options réservées à certaines tranches d'âge (spec 104) : contrôle serveur par
 * participant, obligations limitées à sa tranche, formulaire et paramétrage.
 */
import { describe, it, expect } from "vitest";
import { planSelections, type RuleOption } from "../services/rules";
import { pruneChoices, type Choices } from "@/components/ticketing/OptionField";
import type { PublicOption } from "../schemas";
import { ageGroupsText, openToAge, optionCreateSchema, readAgeGroups } from "../schemas";

const base = { scope: "PARTICIPANT" as const, stock: null, active: true, refundable: true, refundDeadline: null, type: "CHOICE" as const };
const dish = (id: string) => ({ id, label: id, stock: null, closed: false });

const adult: RuleOption = { ...base, id: "adult", label: "Menu adulte", price: 20, choiceGroup: "Repas", ageGroups: ["ADULT", "TEEN"], variants: [dish("yassa")] };
const kid: RuleOption = { ...base, id: "kid", label: "Menu enfant", price: 5, choiceGroup: "Repas", ageGroups: ["CHILD"], variants: [dish("riz")] };
const dessert: RuleOption = { ...base, id: "dessert", label: "Dessert", price: 0, required: true, dependsOn: ["adult"], variants: [dish("fondant")] };
const conso: RuleOption = { ...base, id: "conso", label: "Mode de consommation", price: 0, required: true, dependsOn: ["adult", "kid"], variants: [dish("sur-place")] };
const bib: RuleOption = { ...base, id: "bib", label: "Bavoir", price: 0, type: "CHECKBOX", required: true, ageGroups: ["INFANT"], variants: [] };
const options = new Map([adult, kid, dessert, conso, bib].map((o) => [o.id, o]));
const pick = (optionId: string, variantId: string | null = null) => ({ optionId, variantId, quantity: 1 });

describe("options par tranche d'âge (spec 104)", () => {
  it("un adulte ne peut pas prendre le menu enfant, ni un enfant le menu adulte", () => {
    expect(() => planSelections(0, [pick("kid", "riz"), pick("conso", "sur-place")], options, "Pour Awa", "ADULT")).toThrow(
      /Pour Awa : « Menu enfant » n'est pas proposé à la tranche « Adulte »/
    );
    expect(() => planSelections(1, [pick("adult", "yassa"), pick("dessert", "fondant"), pick("conso", "sur-place")], options, "Pour Léo", "CHILD")).toThrow(
      /n'est pas proposé à la tranche « Enfant »/
    );
  });

  it("chacun prend le menu de sa tranche", () => {
    expect(planSelections(0, [pick("adult", "yassa"), pick("dessert", "fondant"), pick("conso", "sur-place")], options, "Pour Awa", "TEEN")).toHaveLength(3);
    expect(planSelections(1, [pick("kid", "riz"), pick("conso", "sur-place")], options, "Pour Léo", "CHILD")).toHaveLength(2);
  });

  it("une option obligatoire d'une autre tranche n'est jamais exigée", () => {
    expect(planSelections(0, [], options, "Pour Awa", "ADULT")).toEqual([]);
    expect(() => planSelections(2, [], options, "Pour Bébé", "INFANT")).toThrow(/choix requis pour « Bavoir »/);
  });

  it("sans tranche transmise (anciens appels), aucune restriction", () => {
    const noBib = new Map([...options].filter(([id]) => id !== "bib"));
    expect(planSelections(0, [pick("kid", "riz"), pick("conso", "sur-place")], noBib)).toHaveLength(2);
  });

  it("formulaire : changer de tranche retire l'option fermée et ce qui en dépendait", () => {
    const pub = [adult, kid, dessert, conso] as unknown as PublicOption[];
    const forChild = pub.filter((o) => openToAge(o, "CHILD"));
    const chosen: Choices = { adult: { variantId: "yassa", quantity: 1 }, dessert: { variantId: "fondant", quantity: 1 }, conso: { variantId: "sur-place", quantity: 1 } };
    expect(pruneChoices(forChild, chosen)).toEqual({});
  });

  it("paramétrage : tranches dédoublonnées dans l'ordre, lecture tolérante, libellé", () => {
    const data = optionCreateSchema.parse({ label: "Menu", type: "CHOICE", scope: "PARTICIPANT", price: 5, ageGroups: ["CHILD", "ADULT", "CHILD"] });
    expect(data.ageGroups).toEqual(["ADULT", "CHILD"]);
    expect(readAgeGroups(null)).toEqual([]);
    expect(readAgeGroups(["INFANT", "x", "ADULT"])).toEqual(["ADULT", "INFANT"]);
    expect(ageGroupsText([])).toBe("Toutes");
    expect(ageGroupsText(["CHILD", "INFANT"])).toBe("Enfant, Moins de 3 ans");
  });
});
