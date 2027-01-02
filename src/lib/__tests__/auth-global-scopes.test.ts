// Spec 024 — critère « les portées globales sont énumérables ». Un contrôle d'autorisation
// sans église cible (Super Admin ou domaine transverse) doit rester un acte délibéré et
// visible en revue, pas une omission qui repasse inaperçue. Ce test compare l'usage réel de
// `requireSuperAdmin` et `requirePlatformPermission` (importés depuis @/lib/auth) à une
// liste blanche commitée : tout nouvel appel fait échouer la suite tant qu'il n'y est pas
// ajouté explicitement.
//
// Ne couvre PAS les gardes globales locales pré-existantes et indépendantes de ce refactor
// (ex. les fonctions `requireSuperAdmin` dupliquées localement dans certaines routes admin/
// backups et churches) : elles n'ont jamais dépendu de l'ancien `requirePermission` sans
// église et ne présentaient donc pas le défaut H-01.
import { describe, it, expect } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const APP_ROOT = join(__dirname, "../../app");

function listSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const stat = statSync(full);
    if (stat.isDirectory()) out.push(...listSourceFiles(full));
    else if (/\.(ts|tsx)$/.test(entry) && !entry.includes(".test.")) out.push(full);
  }
  return out;
}

function findGlobalScopeUsages(guardName: string): string[] {
  const hits: string[] = [];
  for (const file of listSourceFiles(APP_ROOT)) {
    const content = readFileSync(file, "utf-8");
    const importsGuard = new RegExp(
      `import\\s*{[^}]*\\b${guardName}\\b[^}]*}\\s*from\\s*["']@/lib/auth["']`
    ).test(content);
    if (importsGuard && content.includes(`${guardName}(`)) {
      hits.push(relative(APP_ROOT, file));
    }
  }
  return hits.sort();
}

// L'historique et les paramètres d'une église en sont sortis : ils relèvent de church:settings,
// évaluée dans l'église (Admin de l'église). L'icône de l'application (spec 069) vaut pour toute
// l'instance : réglage de plateforme, jamais évalué dans une église. La base de l'assistant
// (spec 075) est commune à l'instance : son administration aussi. L'interrupteur d'instance des
// assistants IA (MCP, spec 081) aussi : chaque église l'active ensuite pour elle-même. L'approbation des
// domaines dédiés des sites d'événement (spec 084) est une décision de plateforme.
// La garde d'adresse (`(auth)/page-gates.ts`) rejoue celle des pages de plateforme ci-dessous
// pour répondre un vrai 403 : elle n'ouvre rien de plus.
const EXPECTED_SUPER_ADMIN_FILES = [
  "(auth)/page-gates.ts",
  "(auth)/plateforme/assistant/page.tsx",
  "(auth)/plateforme/mcp/page.tsx",
  "(auth)/plateforme/eglises/nouvelle/page.tsx",
  "(auth)/plateforme/eglises/page.tsx",
  // Instance de démo seulement (KOINONIA_DEMO) : désigner les opérateurs de démo (docs/demo.md).
  "(auth)/profile/demo/page.tsx",
  "api/admin/app-icon/preview/route.ts",
  "api/admin/app-icon/route.ts",
  "api/assistant/_shared.ts",
  // Mise en place directe d'un pilotage financier (spec 106), sans code : engage deux églises.
  "api/finance-delegations/direct/route.ts",
  "api/mcp/settings/route.ts",
  "api/ticketing/site-domains/[domainId]/route.ts",
  "api/ticketing/site-domains/route.ts",
].sort();

const EXPECTED_PLATFORM_PERMISSION_FILES = [
  "api/jobs/freelance/missions/route.ts",
  "api/jobs/freelance/profiles/route.ts",
  "api/jobs/route.ts",
  "api/jobs/seekers/route.ts",
].sort();

describe("portées globales énumérables (T18)", () => {
  it("requireSuperAdmin n'est appelé que depuis la liste blanche commitée", () => {
    expect(findGlobalScopeUsages("requireSuperAdmin")).toEqual(EXPECTED_SUPER_ADMIN_FILES);
  });

  it("requirePlatformPermission n'est appelé que depuis la liste blanche commitée (module emploi)", () => {
    expect(findGlobalScopeUsages("requirePlatformPermission")).toEqual(
      EXPECTED_PLATFORM_PERMISSION_FILES
    );
  });
});
