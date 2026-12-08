import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./roles";

/**
 * Portail d'accueil (spec 094) : éditeur, publication, puis page publique sans session, à 390 px,
 * avec contrôle d'accessibilité. Seul parcours qui écrit (le portail de la base jetable) : un seul
 * projet le joue, pour que deux publications ne se croisent pas.
 */
test("portail d'accueil : éditer, publier, consulter sans compte à 390 px", async ({ asRole, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await asRole("admin");
  await page.goto("/personnes/portail-accueil");
  await expect(page.getByRole("heading", { level: 1, name: "Portail des nouveaux" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Aperçu du brouillon" })).toBeVisible();

  await page.getByRole("button", { name: /^(Publier|Republier)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publier" }).click();
  await expect(page.getByText("Publié", { exact: true })).toBeVisible();

  await page.getByRole("tab", { name: "Diffusion" }).click();
  await expect(page.getByRole("link", { name: "PNG haute définition" })).toBeVisible();
  await expect(page.getByRole("link", { name: "SVG" })).toBeVisible();
  const address = await page.getByRole("link", { name: "Ouvrir la page publique" }).getAttribute("href");
  expect(address).toContain("/bienvenue/");

  const anonymous = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
  const visitor = await anonymous.newPage();
  await visitor.goto(new URL(address as string).pathname);
  await expect(visitor.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(visitor.getByText("Page non disponible")).toHaveCount(0);
  expect((await anonymous.cookies()).filter((c) => c.name.includes("session-token"))).toEqual([]);
  const overflow = await visitor.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "défilement horizontal à 390 px").toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page: visitor }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);

  // Adresse inconnue : la page « non disponible ».
  await visitor.goto("/bienvenue/adresse-inconnue");
  await expect(visitor.getByRole("heading", { name: "Page non disponible" })).toBeVisible();
  await anonymous.close();
});
