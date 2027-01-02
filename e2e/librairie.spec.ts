import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./roles";

/**
 * Librairie (spec 097, lot 8a) : vue gestionnaire et vue client (vitrine), contrôle
 * d'accessibilité (axe, WCAG 2 A + AA) sur ordinateur et téléphone. Données fictives seulement.
 */
async function scan(page: Page, key: string) {
  // Une feuille qui monte encore (280 ms) recouvre la page à moitié : axe mesurerait des
  // contrastes de transition. On attend la fin des animations finies avant d'analyser.
  await page.evaluate(async () => {
    const finite = document.getAnimations().filter((a) => a.effect?.getComputedTiming().endTime !== Infinity);
    await Promise.allSettled(finite.map((a) => a.finished));
  });
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(
    violations.map((v) => `${v.id} (${v.impact}) : ${v.nodes.length} élément(s), ex. ${v.nodes[0]?.target.join(" ")}`),
    `violations axe — ${key}`
  ).toEqual([]);
}

async function noHorizontalScroll(page: Page, label: string) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `défilement horizontal — ${label}`).toBeLessThanOrEqual(0);
}

test("STAR hors de l'équipe : la librairie n'existe pas pour lui (404)", async ({ asRole }) => {
  const page = await asRole("star");
  // Page rendue en flux : le code HTTP est déjà parti, seul le contenu fait foi (notFound()).
  await page.goto("/ressources/librairie/catalogue");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Page introuvable");
  await expect(page.getByText("Catalogue", { exact: true })).toHaveCount(0);
});

const SCREENS = ["", "/catalogue", "/stock", "/ventes", "/reservations", "/statistiques", "/tresorerie", "/commandes", "/parametres"];

for (const screen of SCREENS) {
  test(`a11y librairie${screen || " (accueil)"}`, async ({ asRole }, info) => {
    const page = await asRole("admin");
    await page.goto(`/ressources/librairie${screen}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await scan(page, `${info.project.name}/librairie${screen}`);
    await noHorizontalScroll(page, `librairie${screen}`);
  });
}

test("navigation : onglets entre écrans, retour à l'accueil de la librairie", async ({ asRole }, info) => {
  const page = await asRole("admin");
  await page.goto("/ressources/librairie");
  // Accueil : une carte par écran, et la vitrine à portée.
  await expect(page.getByRole("link", { name: /Catalogue/ })).toBeVisible();
  await expect(page.getByRole("link", { name: "Voir la vitrine" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Écrans de la librairie" })).toHaveCount(0);

  await page.goto("/ressources/librairie/stock");
  const tabs = page.getByRole("navigation", { name: "Écrans de la librairie" });
  await expect(tabs.getByRole("link", { name: "Stock" })).toHaveAttribute("aria-current", "page");
  await tabs.getByRole("link", { name: "Statistiques" }).click();
  await expect(page).toHaveURL(/\/ressources\/librairie\/statistiques$/);
  await expect(tabs.getByRole("link", { name: "Statistiques" })).toHaveAttribute("aria-current", "page");
  await scan(page, `${info.project.name}/librairie/onglets`);

  // Retour : lien « Librairie » sur ordinateur, chevron de la barre supérieure sur téléphone.
  const back = info.project.name === "desktop" ? page.getByRole("main").getByRole("link", { name: "Librairie", exact: true }) : page.getByRole("link", { name: "Retour à Librairie" });
  await back.click();
  await expect(page).toHaveURL(/\/ressources\/librairie$/);
});

test("catalogue : modes Tableau et Couvertures, filtre de complétude", async ({ asRole }, info) => {
  const page = await asRole("admin");
  await page.goto("/ressources/librairie/catalogue");
  await page.getByRole("button", { name: "Couvertures", exact: true }).click();
  await expect(page.getByRole("button", { name: "Couvertures", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Complétude").selectOption("incomplete");
  await scan(page, `${info.project.name}/librairie/catalogue-couvertures`);
  // Le mode choisi est mémorisé sur l'appareil.
  await page.reload();
  await expect(page.getByRole("button", { name: "Couvertures", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.getByRole("button", { name: "Tableau", exact: true }).click();
});

/**
 * Seul parcours qui écrit (un livre et la vitrine de la base jetable) : un seul projet le joue.
 * La vitrine est ensuite consultée sans compte à 390 px, dans ses deux modes.
 */
test("vitrine : un livre ajouté se réserve sans compte, en Mosaïque et en Liste à 390 px", async ({ asRole, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await asRole("admin");
  const title = `Livre d'essai ${Date.now()}`;
  const created = await page.request.post("/api/bookshop/books", {
    data: { code: null, title, author: "Auteur fictif", publisher: "Éditions fictives", category: "Essai e2e", description: "Résumé fictif pour le harnais.", price: 12, minStock: 0, isPack: false },
  });
  expect(created.status()).toBe(201);
  const saved = await page.request.put("/api/bookshop/settings", { data: { storefrontEnabled: true, storefrontIntro: "Retrait le dimanche." } });
  expect(saved.ok()).toBe(true);

  await page.goto("/ressources/librairie/reservations");
  const address = await page.getByRole("link", { name: "Ouvrir la vitrine" }).getAttribute("href");
  expect(address).toContain("/librairie/");

  const anonymous = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
  const visitor = await anonymous.newPage();
  await visitor.goto(address as string);
  await expect(visitor.getByRole("heading", { level: 1, name: "Librairie" })).toBeVisible();
  await visitor.getByRole("button", { name: "Essai e2e", exact: true }).click();
  await expect(visitor.getByRole("button", { name: new RegExp(title) }).first()).toBeVisible();
  await expect(visitor.getByText("Sur commande").first()).toBeVisible();
  await scan(visitor, "vitrine/mosaique");
  await noHorizontalScroll(visitor, "vitrine mosaïque");

  // Fiche du livre : résumé, éditeur, et ajout à la réservation.
  await visitor.getByRole("button", { name: new RegExp(title) }).first().click();
  const sheet = visitor.getByRole("dialog", { name: title });
  await expect(sheet.getByText("Éditions fictives")).toBeVisible();
  await expect(sheet.getByText("Résumé fictif pour le harnais.")).toBeVisible();
  await scan(visitor, "vitrine/fiche");
  await sheet.getByRole("button", { name: "Ajouter à ma réservation" }).click();
  await visitor.keyboard.press("Escape");

  // La réservation reste à portée sur téléphone.
  await expect(visitor.getByRole("link", { name: /Ma réservation · 1 livre/ })).toBeVisible();

  await visitor.getByRole("button", { name: "Liste", exact: true }).click();
  await expect(visitor.getByRole("button", { name: "Liste", exact: true })).toHaveAttribute("aria-pressed", "true");
  await scan(visitor, "vitrine/liste");
  await noHorizontalScroll(visitor, "vitrine liste");

  expect((await anonymous.cookies()).filter((c) => c.name.includes("session-token"))).toEqual([]);
  await anonymous.close();
});

test("statistiques : vue d'ensemble et Data Studio (lot 8b)", async ({ asRole }, info) => {
  const page = await asRole("admin");
  await page.goto("/ressources/librairie/statistiques");
  await expect(page.getByRole("tab", { name: "Vue d'ensemble" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("tab", { name: "Data Studio" }).click();
  await expect(page.getByLabel("Lignes", { exact: true })).toBeVisible();
  await scan(page, `${info.project.name}/librairie/statistiques-studio`);
  await noHorizontalScroll(page, "librairie/statistiques-studio");
});

/**
 * Lots de réception (lot 8c) : un lot de deux livres saisi en une fois, lu par lot dans
 * Stock › Réceptions avec son lien Metanoia ; la vitrine dit « Plus que N » sous le seuil.
 * Écrit dans la base jetable : un seul projet le joue, l'écran est ensuite vu à 390 px.
 */
test("réceptions : un lot de deux livres, son détail, et « Plus que N » en vitrine", async ({ asRole, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await asRole("admin");
  const stamp = Date.now();
  const book = async (title: string, minStock: number) => {
    const res = await page.request.post("/api/bookshop/books", { data: { code: null, title, author: null, publisher: null, category: "Lot e2e", description: null, price: 10, minStock, isPack: false } });
    expect(res.status()).toBe(201);
    return ((await res.json()) as { id: string }).id;
  };
  const a = await book(`Lot A ${stamp}`, 5);
  const b = await book(`Lot B ${stamp}`, 0);
  const origin = await page.request.post("/api/bookshop/origins", { data: { name: `Dépôt e2e ${stamp}`, kind: "CONSIGNMENT", reversePct: 70, priority: 50 } });
  expect(origin.status()).toBe(201);
  const originId = ((await origin.json()) as { id: string }).id;
  const label = `Lot d'essai ${stamp}`;
  const batch = await page.request.post("/api/bookshop/receipt-batches", {
    data: { originId, date: "2026-11-05", label, externalRef: `PIECE-${stamp}`, externalUrl: "https://example.org/piece", note: null, lines: [{ bookId: a, quantity: 2 }, { bookId: b, quantity: 8, unitCost: 4 }] },
  });
  expect(batch.status()).toBe(201);

  await page.goto("/ressources/librairie/stock");
  await page.getByRole("tab", { name: "Réceptions" }).click();
  // DataTable rend la carte (téléphone) et le tableau (ordinateur) : seul le visible compte.
  await expect(page.getByText(label).filter({ visible: true })).toBeVisible();
  await expect(page.getByRole("link", { name: `PIECE-${stamp}` }).filter({ visible: true })).toBeVisible();
  await page.getByRole("button", { name: "Nouveau lot" }).click();
  await expect(page.getByRole("dialog", { name: "Nouveau lot de réception" })).toBeVisible();
  await scan(page, "desktop/librairie/nouveau-lot");
  await page.keyboard.press("Escape");

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", storageState: await page.context().storageState() });
  const phone = await mobile.newPage();
  await phone.goto("/ressources/librairie/stock");
  await phone.getByRole("tab", { name: "Réceptions" }).click();
  await expect(phone.getByText(label).filter({ visible: true })).toBeVisible();
  await noHorizontalScroll(phone, "librairie/stock-lots");
  await mobile.close();

  // Vitrine : 2 exemplaires pour un seuil de 5 ⇒ « Plus que 2 » ; 8 pour un seuil nul ⇒ « Disponible ».
  const saved = await page.request.put("/api/bookshop/settings", { data: { storefrontEnabled: true, storefrontIntro: "Retrait le dimanche." } });
  expect(saved.ok()).toBe(true);
  await page.goto("/ressources/librairie/reservations");
  const address = await page.getByRole("link", { name: "Ouvrir la vitrine" }).getAttribute("href");
  await page.goto(address as string);
  await page.getByRole("button", { name: "Lot e2e", exact: true }).click();
  await expect(page.getByText("Plus que 2 exemplaires").filter({ visible: true }).first()).toBeVisible();
  await expect(page.getByText("Disponible", { exact: true }).filter({ visible: true }).first()).toBeVisible();
});

test("à portée de main : la recherche mène à la caisse, l'Accueil ouvre les ajustements (lot 8d)", async ({ asRole }, info) => {
  const page = await asRole("admin");
  await page.goto("/accueil");
  const opener =
    info.project.name === "mobile"
      ? page.getByRole("button", { name: "Rechercher", exact: true })
      : page.getByRole("button", { name: /Rechercher/ }).first();
  await opener.click();
  await page.getByRole("combobox", { name: /Rechercher une page/ }).fill("caisse");
  const hit = page.getByRole("option", { name: /Caisse.*Ressources · Librairie/ });
  await expect(hit).toBeVisible();
  await hit.click();
  await expect(page).toHaveURL(/\/ressources\/librairie\/caisse$/);

  // Lien « Ajustements à relire » de la carte : l'onglet s'ouvre directement.
  await page.goto("/ressources/librairie/stock?onglet=ajustements");
  await expect(page.getByRole("tab", { name: /Ajustements/ })).toHaveAttribute("aria-selected", "true");
});

/**
 * Série et tome (lot 8e) : deux tomes d'une série au titre long se distinguent sur téléphone
 * (le titre se coupe, jamais la pastille du tome), et le scanner les trouve par la série et le
 * tome, sans code-barres. Écrit dans la base jetable : un seul projet le joue, à 390 px.
 */
test("série et tome : visibles sur téléphone, trouvés au scanner sans code-barres", async ({ asRole, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const page = await asRole("admin");
  const series = `Saga e2e ${Date.now()}`;
  const title = "Un titre volontairement très long pour être coupé sur un écran de téléphone";
  for (const volume of ["1", "Tome 2"]) {
    const res = await page.request.post("/api/bookshop/books", {
      data: { code: null, title, series, volume, author: "Auteur fictif", publisher: null, category: "Série e2e", description: null, price: 9, minStock: 0, isPack: false },
    });
    expect(res.status()).toBe(201);
    expect(((await res.json()) as { volume: string }).volume).toBe(volume === "1" ? "1" : "2");
  }

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR", storageState: await page.context().storageState() });
  const phone = await mobile.newPage();
  await phone.goto("/ressources/librairie/scanner");
  await phone.getByLabel("Ou chercher : code, titre ou série").fill(`${series} tome 2`);
  const found = phone.getByRole("list", { name: "Livres trouvés" });
  await expect(found.getByRole("button")).toHaveCount(1);
  await expect(found.getByText("Tome 2", { exact: true })).toBeVisible();
  await scan(phone, "mobile/librairie/scanner-recherche");
  await noHorizontalScroll(phone, "librairie/scanner-recherche");
  await found.getByRole("button").click();
  // Choisi comme s'il était scanné : il rejoint le panier.
  const basket = phone.getByRole("region", { name: "Panier" });
  await expect(basket.getByText("Tome 2", { exact: true })).toBeVisible();
  await expect(basket.getByRole("button", { name: `Retirer ${title} — Tome 2` })).toBeVisible();

  // Catalogue sur téléphone : les deux tomes se lisent sans la couverture.
  await phone.goto("/ressources/librairie/catalogue");
  await phone.getByRole("searchbox", { name: "Rechercher un livre" }).fill(series);
  await expect(phone.getByText("Tome 1", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await expect(phone.getByText("Tome 2", { exact: true }).filter({ visible: true }).first()).toBeVisible();
  await noHorizontalScroll(phone, "librairie/catalogue-tomes");
  await mobile.close();
});
