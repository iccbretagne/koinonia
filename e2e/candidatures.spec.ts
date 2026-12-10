import AxeBuilder from "@axe-core/playwright";
import type { Page } from "@playwright/test";
import { expect, test } from "./roles";

/**
 * Formulaire de candidature paramétrable (spec 103, plan : « Stratégie de tests », E2E).
 *
 * - Formulaire public sans compte, ordinateur et mobile, contrôle axe : lecture seule.
 * - Constructeur (ordinateur seulement, il écrit) : retirer une question, mettre en ligne, voir la
 *   nouvelle version sur la page publique, préparer un envoi, puis relire la candidature reçue sur
 *   le formulaire d'origine (créée par `db:seed:dev`), qui garde ses questions et ses réponses.
 *
 * L'envoi est intercepté : la route publique dépose la photo sur S3, absent du job e2e. On vérifie
 * ce que le navigateur envoie (version en ligne, question retirée absente), pas l'enregistrement,
 * couvert par les tests Vitest de la route.
 *
 * Turnstile : la page exige des clés (« non disponible » sans elles), posées dans le job e2e. Le
 * script de Cloudflare est remplacé par un widget factice qui rend un jeton : aucun appel sortant,
 * et le serveur ne vérifie rien puisque l'envoi est intercepté.
 */

const CHURCH_SLUG = "icc-kervignac";
const SERVIR = `/servir/${CHURCH_SLUG}`;
const REMOVED = "Métier / profession (facultatif)";

// 1×1 PNG valide : la photo d'identité est obligatoire côté navigateur.
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

/** Remplace le script Turnstile par un widget qui rend aussitôt un jeton. */
async function fakeTurnstile(page: Page) {
  await page.route("https://challenges.cloudflare.com/turnstile/**", (route) =>
    route.fulfill({
      contentType: "text/javascript",
      body: `window.turnstile = {
        render(el, o) { setTimeout(() => o.callback("e2e-token"), 0); return "w"; },
        reset() {}, remove() {},
      };`,
    })
  );
}

async function expectPublicForm(page: Page) {
  await expect(page.getByRole("heading", { level: 1, name: "Servir dans l'église" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Qui es-tu ?" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Envoyer ma fiche" })).toBeVisible();
}

test("formulaire public de candidature : sans compte, sans défilement horizontal, axe", async ({ browser }, info) => {
  const anonymous = await browser.newContext(info.project.use);
  const page = await anonymous.newPage();
  await fakeTurnstile(page);
  await page.goto(SERVIR);
  await expectPublicForm(page);
  expect((await anonymous.cookies()).filter((c) => c.name.includes("session-token"))).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, "défilement horizontal").toBeLessThanOrEqual(0);
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.map((v) => `${v.id} : ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  // Église inconnue : même « non disponible », sans distinguer les cas.
  await page.goto("/servir/eglise-inconnue");
  await expect(page.getByRole("button", { name: "Envoyer ma fiche" })).toHaveCount(0);
  await anonymous.close();
});

test("constructeur : retirer une question, mettre en ligne, relire une candidature antérieure", async ({ asRole, browser }, info) => {
  test.skip(info.project.name !== "desktop");
  const admin = await asRole("admin");

  // 1. Retirer une question facultative et mettre en ligne (une relance la trouve déjà retirée).
  await admin.goto("/personnes/candidatures/formulaire");
  await expect(admin.getByRole("heading", { level: 1, name: "Formulaire de candidature" })).toBeVisible();
  const remove = admin.getByRole("button", { name: `Supprimer « ${REMOVED} »` });
  if (await remove.count()) {
    await remove.click();
    await admin.getByRole("button", { name: "Enregistrer le brouillon" }).click();
    await expect(admin.getByText("Brouillon enregistré")).toBeVisible();
    await admin.getByRole("button", { name: "Mettre en ligne" }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Mettre en ligne" }).click();
    await expect(admin.getByText("Formulaire mis en ligne")).toBeVisible();
  }
  await expect(admin.getByText(/En ligne : version \d+/)).toBeVisible();
  await expect(remove).toHaveCount(0);
  // Les questions d'identité ne se suppriment pas.
  await expect(admin.getByRole("button", { name: "Supprimer « Prénom »" })).toBeDisabled();

  // 2. La page publique sert la nouvelle version ; l'envoi porte sa référence, sans la question retirée.
  const anonymous = await browser.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" });
  const visitor = await anonymous.newPage();
  await fakeTurnstile(visitor);
  await visitor.goto(SERVIR);
  await expectPublicForm(visitor);
  await expect(visitor.getByLabel(REMOVED)).toHaveCount(0);

  await visitor.getByLabel("Photo d'identité").setInputFiles({ name: "photo.png", mimeType: "image/png", buffer: PNG });
  await visitor.getByLabel("Prénom").fill("Léa");
  await visitor.getByLabel("Nom", { exact: true }).fill("Essai");
  await visitor.getByLabel("Date de naissance").fill("1995-03-02");
  await visitor.getByLabel("Téléphone (facultatif)").fill("0611223344");
  await visitor.getByRole("checkbox", { name: /J'accepte|accord/i }).check();

  let sent: { formVersion: string; answers: Record<string, unknown> } | null = null;
  await visitor.route(`**/api/serving/public/${CHURCH_SLUG}`, async (route) => {
    const body = route.request().postDataBuffer()?.toString("latin1") ?? "";
    const field = (name: string) => body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`))?.[1] ?? "";
    sent = { formVersion: field("formVersion"), answers: JSON.parse(Buffer.from(field("answers"), "latin1").toString("utf8") || "{}") };
    await route.fulfill({ status: 201, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
  const submit = visitor.getByRole("button", { name: "Envoyer ma fiche" });
  await expect(submit).toBeEnabled(); // jeton Turnstile reçu
  await submit.click();
  await expect(visitor.getByRole("heading", { name: "Fiche envoyée" })).toBeVisible();
  expect(sent).not.toBeNull();
  const payload = sent as unknown as { formVersion: string; answers: Record<string, unknown> };
  expect(payload.formVersion, "version en ligne, pas le formulaire d'origine").not.toBe("0");
  expect(payload.answers).toMatchObject({ firstName: "Léa", lastName: "Essai", birthDate: "1995-03-02" });
  expect(payload.answers).not.toHaveProperty("profession");
  await anonymous.close();

  // 3. La candidature reçue sur le formulaire d'origine garde sa question et sa réponse.
  await admin.goto("/personnes/candidatures");
  await admin.getByRole("link", { name: "Nathan Exemple" }).click();
  await expect(admin.getByRole("heading", { name: /Nathan Exemple/ })).toBeVisible();
  await expect(admin.getByText("Infirmier", { exact: true })).toBeVisible();
});
