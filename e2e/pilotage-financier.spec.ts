import AxeBuilder from "@axe-core/playwright";
import type { Page, TestInfo } from "@playwright/test";
import { expect, test } from "./roles";

/**
 * Pilotage financier délégué (spec 106) de bout en bout : confier, accepter, tenir, lire, reprendre.
 * Projet à part (`pilotage`), lancé après les autres : il ajoute « Vue régionale » au menu du compte
 * Comptable le temps du scénario. Données fictives seulement.
 */
test.describe.configure({ mode: "serial" });

const OWNER = "ICC Guingamp";
const MOTHER = "ICC Kervignac";

async function check(page: Page, info: TestInfo, key: string) {
  // Fin des transitions (ouverture d'une fenêtre) : sinon axe mesure des couleurs intermédiaires.
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map((a) => a.finished)));
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes[0]?.target.join(" ")}`), `violations axe — ${key}`).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `défilement horizontal — ${key}`).toBeLessThanOrEqual(0);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${key}.png`, fullPage: !info.project.name.includes("mobile") });
}

/** Identifiants des églises, lus une fois par le Super Admin. */
const churches: Record<string, string> = {};

const churchSettings = (page: Page, name: string) => page.goto(`/admin/eglise/${churches[name]}`);

async function chooseAccounts(page: Page, name: string) {
  const loaded = page.waitForEvent("load");
  await page.getByLabel("Changer de comptes").selectOption({ label: name });
  await loaded;
  await expect(page.getByRole("region", { name: "Comptes affichés" })).toContainText(name);
}

let code = "";

test("l'église confie ses comptes : code montré une seule fois", async ({ asRole }, info) => {
  const page = await asRole("super-admin");
  const list = (await (await page.request.get("/api/churches")).json()) as { id: string; name: string }[];
  for (const c of list) churches[c.name] = c.id;
  await churchSettings(page, OWNER);
  await expect(page.getByRole("heading", { name: "Pilotage financier" })).toBeVisible();
  await check(page, info, "01-parametres-avant");
  await page.getByRole("button", { name: "Confier les comptes" }).click();
  await expect(page.getByRole("radio", { name: /Pilotage complet/ })).toBeChecked();
  await check(page, info, "02-confier-droits");
  await page.getByRole("button", { name: "Créer le code" }).click();
  code = (await page.getByText(/^[A-Z2-9]{4}-[A-Z2-9]{4}-[A-Z2-9]{4}$/).textContent()) ?? "";
  expect(code).toHaveLength(14);
  await page.getByRole("button", { name: "Terminé" }).click();
  await expect(page.getByText("Code en attente")).toBeVisible();
  await expect(page.getByText(code)).toHaveCount(0);
});

test("l'Admin de l'église mère accepte et nomme la compta", async ({ asRole }, info) => {
  const page = await asRole("admin");
  await churchSettings(page, MOTHER);
  await page.getByRole("button", { name: "Saisir un code reçu" }).click();
  const field = page.getByLabel("Code reçu");
  await field.fill("AAAA-BBBB-CCCC");
  await page.getByRole("button", { name: "Lire le code" }).click();
  await expect(page.getByText("Code inconnu, expiré ou déjà utilisé")).toBeVisible();
  await field.fill(code.toLowerCase());
  await page.getByRole("button", { name: "Lire le code" }).click();
  await expect(page.getByText(`${OWNER} vous confie ses comptes.`)).toBeVisible();
  await page.getByRole("checkbox", { name: "Comptable (Comptable)" }).check();
  await check(page, info, "03-accepter");
  await page.getByRole("button", { name: "Accepter" }).click();
  await expect(page.getByText("Pilotage complet · tenus par Comptable")).toBeVisible();
  await check(page, info, "04-parametres-mere");
});

test("le Comptable tient les comptes : vue régionale, trésorerie, autres écrans", async ({ asRole }, info) => {
  const page = await asRole("comptable");
  await page.goto("/finances/regional");
  await expect(page.getByRole("heading", { name: OWNER })).toBeVisible();
  await check(page, info, "05-vue-regionale");
  await page.getByRole("button", { name: `Ouvrir les comptes de ${OWNER}` }).click();
  await expect(page).toHaveURL(/\/finances\/demandes$/);
  await expect(page.getByRole("region", { name: "Comptes affichés" })).toContainText(`Vous tenez les comptes de ${OWNER}`);
  // Les demandes de sa propre église ne s'y mêlent pas.
  await expect(page.getByText("Location de matériel sono")).toHaveCount(0);
  await expect(page.getByRole("link", { name: /Nouvelle demande/ })).toHaveCount(0);
  await check(page, info, "06-demandes-pilotees");

  await page.goto("/finances/tresorerie");
  await expect(page.getByRole("region", { name: "Comptes affichés" })).toContainText(OWNER);
  // Premier usage : la caisse de l'église pilotée se crée ici (déjà faite par l'autre viewport).
  if (await page.getByText("Commencez par vos comptes").isVisible()) {
    await page.getByLabel("Nom", { exact: true }).fill("Caisse de Guingamp");
    await page.getByLabel("Solde de départ (€)").fill("120");
    await page.getByRole("button", { name: "Créer le compte" }).click();
  }
  await expect(page.getByRole("link", { name: "Saisir une collecte" })).toBeVisible();
  await expect(page.getByText("Caisse de Guingamp").first()).toBeVisible();
  await check(page, info, "07-tresorerie-pilotee");
  await page.goto("/finances/statistiques");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  // Ni les membres, ni la page de dons, ni les paramètres de l'autre église.
  await page.goto("/finances/dons");
  await expect(page.getByText("La page de dons ne se confie pas")).toBeVisible();
  await check(page, info, "08-dons-non-delegues");
  await page.getByRole("button", { name: "Revenir à mes comptes" }).click();
  await expect(page.getByRole("region", { name: "Comptes affichés" })).toContainText(`Comptes de votre église : ${MOTHER}`);
  // La caisse créée appartient à l'église pilotée, jamais à l'église mère.
  await page.goto("/finances/tresorerie");
  await expect(page.getByText("Caisse de Guingamp")).toHaveCount(0);
});

test("un onglet resté sur une autre église ne peut pas écrire (412)", async ({ asRole }) => {
  const page = await asRole("comptable");
  await page.goto("/finances/demandes");
  await chooseAccounts(page, OWNER);
  const status = await page.evaluate(async () => {
    const res = await fetch("/api/accounting/tresorerie/accounts", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-finance-church": "autre-eglise" },
      body: JSON.stringify({ name: "Caisse", kind: "CASH", openingBalance: 0, openingDate: "2026-12-01" }),
    });
    return res.status;
  });
  expect(status).toBe(412);
  await chooseAccounts(page, MOTHER);
});

test("droits réduits à la consultation : plus aucun geste d'écriture", async ({ asRole }, info) => {
  const admin = await asRole("super-admin");
  await churchSettings(admin, OWNER);
  await admin.getByRole("button", { name: "Changer les droits" }).click();
  await admin.getByRole("radio", { name: /^Consultation/ }).check();
  await admin.getByRole("button", { name: "Enregistrer les droits" }).click();
  await expect(admin.getByText("Droits enregistrés")).toBeVisible();

  const page = await asRole("comptable");
  await page.goto("/finances/regional");
  await page.getByRole("button", { name: `Ouvrir les comptes de ${OWNER}` }).click();
  await expect(page.getByText("Demandes financières, en consultation")).toBeVisible();
  await page.goto("/finances/tresorerie");
  await expect(page.getByText("Caisse de Guingamp").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Saisir une collecte" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Réglages" })).toHaveCount(0);
  await check(page, info, "09-tresorerie-consultation");
  await page.goto("/finances/tresorerie?onglet=registre");
  await expect(page.getByRole("button", { name: /Ajouter un mouvement/ })).toHaveCount(0);
  await check(page, info, "09b-registre-consultation");
});

test("l'église reprend ses comptes : accès retiré aussitôt", async ({ asRole }, info) => {
  const page = await asRole("comptable");
  await page.goto("/finances/demandes");
  await chooseAccounts(page, OWNER);

  const admin = await asRole("super-admin");
  await churchSettings(admin, OWNER);
  await check(admin, info, "10-parametres-confies");
  await admin.getByRole("button", { name: "Reprendre les comptes" }).click();
  await admin.getByRole("button", { name: "Mettre fin" }).click();
  await expect(admin.getByText("Tenus sur place")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("region", { name: "Comptes affichés" })).toHaveCount(0);
  await expect(page.getByText("Location de matériel sono").filter({ visible: true }).first()).toBeVisible();
});

test("le Super Admin met en place directement, pour toute l'équipe compta", async ({ asRole }, info) => {
  const admin = await asRole("super-admin");
  await churchSettings(admin, OWNER);
  await admin.getByRole("button", { name: "Mettre en place directement" }).click();
  await admin.getByLabel("Église qui tiendra les comptes").selectOption({ label: MOTHER });
  await admin.getByRole("radio", { name: /Toute l'équipe compta/ }).check();
  await check(admin, info, "11-mise-en-place-directe");
  await admin.getByRole("button", { name: "Mettre en place", exact: true }).click();
  await expect(admin.getByText("Pilotage en place")).toBeVisible();

  const page = await asRole("comptable");
  await page.goto("/finances/regional");
  await expect(page.getByRole("heading", { name: OWNER })).toBeVisible();

  // Retour à l'état initial pour les autres scénarios.
  await admin.getByRole("button", { name: "Reprendre les comptes" }).click();
  await admin.getByRole("button", { name: "Mettre fin" }).click();
  await expect(admin.getByText("Tenus sur place")).toBeVisible();
});
