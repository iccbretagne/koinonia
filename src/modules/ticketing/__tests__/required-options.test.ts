/**
 * Tests — choix obligatoires et options conditionnelles (spec 101, ANO-09).
 *
 * Le paramétrage de référence est générique (aucun code propre à un événement) : deux repas adultes
 * exclusifs, un repas enfant, un dessert proposé et exigé avec un repas adulte, un mode de
 * consommation proposé et exigé avec n'importe quel repas. Les identifiants T01…T25 renvoient à la
 * grille de l'ANO-09 (correspondance complète dans specs/101-options-obligatoires/tasks.md).
 */
import { describe, it, expect } from "vitest";
import { planSelections, type RuleOption } from "../services/rules";
import { missingChoice } from "@/components/ticketing/OptionField";
import type { PublicOption } from "../schemas";
import { applicableOptionIds, dependencyError, missingRequired, pruneSelected, readDependsOn } from "../schemas";

const base = { scope: "PARTICIPANT" as const, stock: null, active: true, refundable: true, refundDeadline: null };
const dish = (id: string, label: string, closed = false) => ({ id, label, stock: null, closed });

const classic: RuleOption = {
  ...base,
  id: "classic",
  label: "Repas adulte classique",
  type: "CHOICE",
  price: 20,
  choiceGroup: "Repas adulte",
  variants: [dish("yassa", "Yassa"), dish("ndole-plantain", "Ndolé plantain"), dish("ndole-bobolo", "Ndolé bobolo")],
};
const fish: RuleOption = { ...classic, id: "fish", label: "Repas adulte poisson", price: 25, variants: [dish("poisson", "Poisson braisé"), dish("ferme", "Plat fermé", true)] };
const child: RuleOption = { ...classic, id: "child", label: "Repas enfant", price: 5, choiceGroup: null, variants: [dish("menu-enfant", "Menu enfant")] };
const dessert: RuleOption = {
  ...classic,
  id: "dessert",
  label: "Dessert du repas adulte",
  price: 0,
  choiceGroup: null,
  required: true,
  dependsOn: ["classic", "fish"],
  variants: [dish("tiramisu", "Tiramisu"), dish("fruit", "Salade de fruits")],
};
const conso: RuleOption = {
  ...classic,
  id: "conso",
  label: "Consommation du repas",
  price: 0,
  choiceGroup: "Mode de consommation",
  required: true,
  dependsOn: ["classic", "fish", "child"],
  variants: [dish("sur-place", "Sur place"), dish("emporter", "À emporter")],
};
const shuttle: RuleOption = { ...base, id: "shuttle", label: "Navette", type: "CHECKBOX", price: 3, scope: "BOOKING", variants: [] };
const all = [classic, fish, child, dessert, conso, shuttle];
const options = new Map(all.map((o) => [o.id, o]));

const pick = (optionId: string, variantId?: string) => ({ optionId, variantId: variantId ?? null, quantity: 1 });
const plan = (selections: ReturnType<typeof pick>[], who = "Pour Awa K") => planSelections(0, selections, options, who);
const total = (selections: ReturnType<typeof pick>[]) => plan(selections).reduce((n, p) => n + p.unitPrice * p.quantity, 0);
const adultMeal = (meal = "classic", variant = "yassa") => [pick(meal, variant), pick("dessert", "tiramisu"), pick("conso", "sur-place")];

describe("choix obligatoires et options conditionnelles (spec 101)", () => {
  describe("contrôle serveur du panier d'un participant", () => {
    it("T01/T02 : sans repas, rien n'est exigé (0 €)", () => {
      expect(plan([])).toEqual([]);
    });

    it("repas facultatif retenu sans plat : refusé, le plat est à choisir", () => {
      expect(() => plan([pick("classic"), pick("dessert", "tiramisu"), pick("conso", "sur-place")])).toThrow(/Choisissez le plat pour « Repas adulte classique »/);
    });

    it("formulaire : menu retenu dans un groupe sans plat → message ; sans repas → rien", () => {
      const pub = all.filter((o) => o.scope === "PARTICIPANT") as unknown as PublicOption[];
      expect(missingChoice(pub, { classic: { quantity: 1 } }, "Pour Awa K")).toBe("Pour Awa K : choisissez le plat pour « Repas adulte classique ».");
      expect(missingChoice(pub, {}, "Pour Awa K")).toBeNull();
    });

    it("T03 : repas classique, dessert et consommation : 20 €", () => {
      expect(total(adultMeal())).toBe(20);
    });

    it("T04/T05 : variantes du même repas, choix associés conservés", () => {
      for (const v of ["ndole-plantain", "ndole-bobolo"]) {
        const planned = plan(adultMeal("classic", v));
        expect(planned.map((p) => p.variantId)).toEqual([v, "tiramisu", "sur-place"]);
        expect(planned.reduce((n, p) => n + p.unitPrice, 0)).toBe(20);
      }
    });

    it("T06 : repas poisson : 25 €", () => {
      expect(total(adultMeal("fish", "poisson"))).toBe(25);
    });

    it("T07 : repas enfant avec consommation, sans dessert : 5 €", () => {
      expect(total([pick("child", "menu-enfant"), pick("conso", "emporter")])).toBe(5);
    });

    it("T08 : repas adulte sans dessert : refusé, message nominatif", () => {
      expect(() => plan([pick("classic", "yassa"), pick("conso", "sur-place")])).toThrow("Pour Awa K : choix requis pour « Dessert du repas adulte ».");
    });

    it("T09 : repas sans consommation : refusé (le groupe est nommé)", () => {
      expect(() => plan([pick("classic", "yassa"), pick("dessert", "fruit")])).toThrow(/choix requis pour « Mode de consommation »/);
      expect(() => plan([pick("child", "menu-enfant")])).toThrow(/Mode de consommation/);
    });

    it("T10 : dessert sans repas adulte : refusé, même avec un repas enfant", () => {
      expect(() => plan([pick("dessert", "tiramisu")])).toThrow(/« Dessert du repas adulte » n'est proposé qu'avec « Repas adulte classique » ou « Repas adulte poisson »/);
      expect(() => plan([pick("child", "menu-enfant"), pick("conso", "sur-place"), pick("dessert", "tiramisu")])).toThrow(/n'est proposé qu'avec/);
    });

    it("T11 : consommation sans repas : refusée", () => {
      expect(() => plan([pick("conso", "sur-place")])).toThrow(/« Consommation du repas » n'est proposé qu'avec/);
    });

    it("T14 : deux repas adultes du même groupe : refusé", () => {
      expect(() => plan([pick("classic", "yassa"), pick("fish", "poisson"), pick("dessert", "fruit"), pick("conso", "sur-place")])).toThrow(/ne se cumulent pas/);
    });

    it("T15/T16 : chaque participant contrôlé à part ; 2 × 20 + 25 + 5 = 70 €", () => {
      const carts = [adultMeal(), adultMeal("classic", "ndole-bobolo"), adultMeal("fish", "poisson"), [pick("child", "menu-enfant"), pick("conso", "emporter")]];
      const sum = carts.map((c, i) => planSelections(i, c, options).reduce((n, p) => n + p.unitPrice, 0)).reduce((a, b) => a + b, 0);
      expect(sum).toBe(70);
      // Un participant incomplet est nommé, sans toucher aux autres.
      expect(() => planSelections(3, [pick("child", "menu-enfant")], options)).toThrow(/^Pour le participant 4 : choix requis/);
    });

    it("T17 : requête forgée qui omet une obligation ou force une option non proposée : 400", () => {
      try {
        plan([pick("fish", "poisson")]);
        expect.unreachable();
      } catch (e) {
        expect((e as { statusCode: number }).statusCode).toBe(400);
      }
    });

    it("T18 : plat fermé refusé, y compris pour remplir une obligation", () => {
      expect(() => plan([pick("fish", "ferme"), pick("dessert", "fruit"), pick("conso", "sur-place")])).toThrow(/Choix indisponible/);
    });

    it("T19/T23 : options sans réglage (anciens événements) : facultatives et toujours proposées", () => {
      const legacy = new Map(all.map((o) => [o.id, { ...o, required: undefined, dependsOn: undefined }]));
      expect(planSelections(0, [], legacy)).toEqual([]);
      expect(planSelections(0, [pick("dessert", "fruit")], legacy)).toHaveLength(1);
    });

    it("option obligatoire désactivée : plus exigée", () => {
      const off = new Map(options);
      off.set("dessert", { ...dessert, active: false });
      expect(planSelections(0, [pick("classic", "yassa"), pick("conso", "sur-place")], off)).toHaveLength(2);
    });

    it("la portée réservation n'est pas mêlée à celle du participant", () => {
      expect(planSelections(null, [], options)).toEqual([]);
      expect(planSelections(null, [pick("shuttle")], options)).toHaveLength(1);
    });
  });

  describe("règles pures partagées avec le formulaire", () => {
    const own = all.filter((o) => o.scope === "PARTICIPANT");

    it("T22 : sans repas, dessert et consommation ne sont pas proposés ; ils le sont avec un repas adulte", () => {
      expect([...applicableOptionIds(own, [])].sort()).toEqual(["child", "classic", "fish"]);
      expect(applicableOptionIds(own, ["fish"]).has("dessert")).toBe(true);
      expect(applicableOptionIds(own, ["child"]).has("dessert")).toBe(false);
      expect(applicableOptionIds(own, ["child"]).has("conso")).toBe(true);
    });

    it("T12 : retirer le repas retire dessert et consommation", () => {
      expect([...pruneSelected(own, ["dessert", "conso"])]).toEqual([]);
      expect([...pruneSelected(own, ["child", "dessert", "conso"])].sort()).toEqual(["child", "conso"]);
    });

    it("T13 : passer du classique au poisson garde dessert et consommation", () => {
      expect([...pruneSelected(own, ["fish", "dessert", "conso"])].sort()).toEqual(["conso", "dessert", "fish"]);
    });

    it("un groupe obligatoire est une seule question", () => {
      expect(missingRequired(own, ["classic"]).map((m) => m.label)).toEqual(["Dessert du repas adulte", "Mode de consommation"]);
      expect(missingRequired(own, ["classic", "dessert", "conso"])).toEqual([]);
    });

    it("conditions en chaîne : un enfant non proposé ne rend pas proposé son propre enfant", () => {
      const coffee = { ...dessert, id: "coffee", label: "Café", dependsOn: ["dessert"] };
      expect(applicableOptionIds([...own, coffee], ["dessert"]).has("coffee")).toBe(false);
      expect(applicableOptionIds([...own, coffee], ["classic", "dessert"]).has("coffee")).toBe(true);
    });

    it("readDependsOn : tolère une colonne vide ou mal formée", () => {
      expect(readDependsOn(null)).toEqual([]);
      expect(readDependsOn("x")).toEqual([]);
      expect(readDependsOn(["a", 1, "b"])).toEqual(["a", "b"]);
    });
  });

  describe("cohérence du paramétrage", () => {
    it("paramétrage de référence valide", () => {
      expect(dependencyError(all)).toBeNull();
    });

    it("refuse condition inconnue, sur elle-même, d'une autre portée, dans le même groupe, ou en boucle", () => {
      expect(dependencyError([...all, { ...dessert, id: "x", dependsOn: ["nope"] }])).toMatch(/inconnue/);
      expect(dependencyError([{ ...dessert, dependsOn: ["dessert"] }])).toMatch(/elle-même/);
      expect(dependencyError([...all, { ...dessert, id: "x", dependsOn: ["shuttle"] }])).toBeTruthy();
      expect(dependencyError([classic, { ...fish, dependsOn: ["classic"] }])).toBeTruthy();
      expect(dependencyError([{ ...dessert, id: "a", dependsOn: ["b"] }, { ...dessert, id: "b", dependsOn: ["a"] }])).toMatch(/boucle/);
    });
  });
});
