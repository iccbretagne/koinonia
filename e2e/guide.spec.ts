import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "./roles";

/**
 * Guide du conseiller (spec 094) : rédaction, publication, puis lecture à 390 px avec contrôle
 * d'accessibilité, et refus à un compte sans droit. Écrit le guide de la base jetable : un seul
 * projet le joue.
 */
test("guide du conseiller : rédiger, publier, lire à 390 px", async ({ asRole }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await asRole("admin");
  await page.goto("/personnes/integration/guide/edit");
  await expect(page.getByRole("heading", { level: 1, name: "Rédaction du guide" })).toBeVisible();

  const title = `Bienvenue ${Date.now()}`;
  await page.getByLabel("Titre", { exact: true }).first().fill(title);
  await page.getByRole("button", { name: "Enregistrer le brouillon" }).click();
  await page.getByRole("button", { name: /^(Publier|Republier)$/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Publier" }).click();
  await expect(page.getByText("Publié", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/personnes/integration/guide");
  await expect(page.getByRole("heading", { level: 1, name: "Guide du conseiller" })).toBeVisible();
  await page.getByRole("button", { name: "Sommaire" }).click();
  const toc = page.getByRole("navigation", { name: "Sommaire du guide" });
  await expect(toc.getByRole("link", { name: title })).toBeVisible();
  await toc.getByRole("link").nth(1).click();
  await expect(page).toHaveURL(/\/personnes\/integration\/guide\/.+/);
  await page.getByRole("searchbox", { name: "Rechercher dans le guide" }).fill("accueil");
  await expect(page.getByText(/chapitres? trouvé/)).toBeVisible();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "défilement horizontal à 390 px").toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes[0]?.target.join(" ")}`)).toEqual([]);

  // Sans droit : ni l'écran, ni ses chapitres, ni son API.
  const star = await asRole("reporter");
  for (const address of ["/personnes/integration/guide", "/personnes/integration/guide/edit"]) {
    await star.goto(address);
    await expect(star.getByRole("heading", { name: title })).toHaveCount(0);
    await expect(star.getByRole("heading", { level: 1, name: /Guide du conseiller|Rédaction du guide/ })).toHaveCount(0);
  }
  expect((await star.request.get("/api/integration/guide")).status()).toBe(404);
});
