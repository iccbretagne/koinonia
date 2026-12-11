/**
 * Tests — un seul repas par participant (adulte 20 €, adulte 25 €, enfant 5 €), dessert exigé avec
 * un menu adulte seulement, mode de consommation exigé avec n'importe quel repas (spec 101,
 * paramétrage « Nuit de la Traversée » : les trois repas dans un même groupe au choix unique).
 * Complète `required-options.test.ts`, où le repas enfant est hors du groupe des repas adultes.
 */
import { describe, it, expect } from "vitest";
import { orphanedItems, planSelections, type RuleOption } from "../services/rules";
import { pruneChoices, missingChoice, type Choices } from "@/components/ticketing/OptionField";
import type { PublicOption } from "../schemas";
import { applicableOptionIds, dependencyError } from "../schemas";

const base = { scope: "PARTICIPANT" as const, stock: null, active: true, refundable: true, refundDeadline: null, type: "CHOICE" as const };
const dish = (id: string) => ({ id, label: id, stock: null, closed: false });

const menu20: RuleOption = { ...base, id: "m20", label: "Menus adultes – 20 €", price: 20, choiceGroup: "Repas", variants: [dish("yassa"), dish("ndole")] };
const menu25: RuleOption = { ...base, id: "m25", label: "Menu adulte – 25 €", price: 25, choiceGroup: "Repas", variants: [dish("poisson")] };
const child: RuleOption = { ...base, id: "kid", label: "Menu enfant – 5 €", price: 5, choiceGroup: "Repas", variants: [dish("riz-cookies")] };
const dessert: RuleOption = {
  ...base,
  id: "dessert",
  label: "Dessert au choix",
  price: 0,
  choiceGroup: "Dessert du repas adulte",
  required: true,
  dependsOn: ["m20", "m25"],
  variants: [dish("fondant"), dish("tiramisu")],
};
const conso: RuleOption = {
  ...base,
  id: "conso",
  label: "Mode de consommation",
  price: 0,
  choiceGroup: "Mode de consommation",
  required: true,
  dependsOn: ["m20", "m25", "kid"],
  variants: [dish("sur-place"), dish("emporter")],
};
const all = [menu20, menu25, child, dessert, conso];
const options = new Map(all.map((o) => [o.id, o]));
const pub = all as unknown as PublicOption[];

const pick = (optionId: string, variantId: string) => ({ optionId, variantId, quantity: 1 });
const plan = (i: number, s: ReturnType<typeof pick>[]) => planSelections(i, s, options, `Pour P${i + 1}`);
const sum = (s: ReturnType<typeof pick>[]) => plan(0, s).reduce((n, p) => n + p.unitPrice * p.quantity, 0);

describe("un seul repas par participant, dessert et consommation conditionnels", () => {
  it("paramétrage cohérent", () => {
    expect(dependencyError(all)).toBeNull();
  });

  it("participant sans repas : ni dessert ni consommation proposés, 0 €", () => {
    expect([...applicableOptionIds(all, [])].sort()).toEqual(["kid", "m20", "m25"]);
    expect(sum([])).toBe(0);
  });

  it("menu adulte 20 € : dessert et consommation exigés, 20 €", () => {
    expect(() => plan(0, [pick("m20", "yassa"), pick("conso", "sur-place")])).toThrow(/Dessert du repas adulte/);
    expect(() => plan(0, [pick("m20", "yassa"), pick("dessert", "tiramisu")])).toThrow(/Mode de consommation/);
    expect(sum([pick("m20", "yassa"), pick("dessert", "tiramisu"), pick("conso", "sur-place")])).toBe(20);
  });

  it("menu adulte 25 € : 25 €", () => {
    expect(sum([pick("m25", "poisson"), pick("dessert", "fondant"), pick("conso", "emporter")])).toBe(25);
  });

  it("menu enfant 5 € : consommation exigée, dessert jamais proposé", () => {
    expect(applicableOptionIds(all, ["kid"]).has("dessert")).toBe(false);
    expect(sum([pick("kid", "riz-cookies"), pick("conso", "emporter")])).toBe(5);
    expect(() => plan(0, [pick("kid", "riz-cookies"), pick("conso", "emporter"), pick("dessert", "fondant")])).toThrow(/n'est proposé qu'avec/);
  });

  it("cumul de deux repas (adulte + enfant, ou deux adultes) : refusé", () => {
    expect(() => plan(0, [pick("m20", "yassa"), pick("kid", "riz-cookies"), pick("dessert", "tiramisu"), pick("conso", "sur-place")])).toThrow(/ne se cumulent pas/);
    expect(() => plan(0, [pick("m20", "yassa"), pick("m25", "poisson"), pick("dessert", "tiramisu"), pick("conso", "sur-place")])).toThrow(/ne se cumulent pas/);
  });

  it("consommation sans repas : refusée", () => {
    expect(() => plan(0, [pick("conso", "sur-place")])).toThrow(/n'est proposé qu'avec/);
  });

  it("formulaire : passer d'un menu adulte au menu enfant retire le dessert, garde la consommation", () => {
    const adult: Choices = { m20: { variantId: "yassa", quantity: 1 }, dessert: { variantId: "tiramisu", quantity: 1 }, conso: { variantId: "sur-place", quantity: 1 } };
    const switched: Choices = { ...adult, m20: undefined, kid: { variantId: "riz-cookies", quantity: 1 } };
    expect(Object.keys(pruneChoices(pub, switched)).sort()).toEqual(["conso", "kid"]);
  });

  it("formulaire : retirer le repas après le dessert retire dessert et consommation", () => {
    const none: Choices = { m20: undefined, dessert: { variantId: "tiramisu", quantity: 1 }, conso: { variantId: "sur-place", quantity: 1 } };
    expect(pruneChoices(pub, none)).toEqual({});
    expect(missingChoice(pub, {}, "Pour P1")).toBeNull();
  });

  it("plusieurs participants, choix différents, contrôlés chacun à part : 20 + 25 + 5 + 0 = 50 €", () => {
    const carts = [
      [pick("m20", "ndole"), pick("dessert", "fondant"), pick("conso", "sur-place")],
      [pick("m25", "poisson"), pick("dessert", "tiramisu"), pick("conso", "emporter")],
      [pick("kid", "riz-cookies"), pick("conso", "sur-place")],
      [],
    ];
    const planned = carts.flatMap((c, i) => plan(i, c));
    expect(planned.reduce((n, p) => n + p.unitPrice * p.quantity, 0)).toBe(50);
    // Le dessert du participant 1 ne rend pas le dessert proposé au participant 3 (repas enfant).
    expect(() => plan(2, [pick("kid", "riz-cookies"), pick("conso", "sur-place"), pick("dessert", "fondant")])).toThrow(/^Pour P3/);
  });

  it("serveur : un repas retiré laisse sans objet dessert et consommation du même participant, pas ceux d'un autre", () => {
    const held = (id: string, participantId: string, o: RuleOption) => ({ id, participantId, option: { ...o, choiceGroup: o.choiceGroup ?? null, dependsOn: o.dependsOn ?? [] } });
    const items = [
      held("d1", "p1", dessert),
      held("c1", "p1", conso),
      held("m2", "p2", menu25),
      held("d2", "p2", dessert),
      held("c2", "p2", conso),
      held("k3", "p3", child),
      held("c3", "p3", conso),
    ];
    expect(orphanedItems(items).sort()).toEqual(["c1", "d1"]);
  });
});
