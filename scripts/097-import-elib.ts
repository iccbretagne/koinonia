/**
 * Spec 097, lot 2 — reprise des données d'eLib dans la librairie d'une église.
 *
 * Source : le dump MariaDB/MySQL remis par l'équipe eLib (« eLib Database Handover Export »).
 * Chaque passage remplace toutes les données de librairie de l'église, puis compare eLib et
 * Koinonia (stock par livre et origine, chiffre d'affaires et dû par jour, reversements, nombre
 * d'éléments, arrondis). Rapport Markdown et JSON écrit à chaque passage.
 *
 * **Manuel uniquement** : jamais lancé par la CI, `prisma migrate deploy` ni le déploiement.
 *
 * Usage (développement ; sur le serveur : `node --env-file=… dist/097-import-elib.mjs`, compilé
 * par `npm run build:scripts`, voir docs/deploiement/runbooks.md) :
 *   npx tsx scripts/097-import-elib.ts --church <slug> --file elib.sql                  # essai à blanc
 *   npx tsx scripts/097-import-elib.ts --church <slug> --file elib.sql --apply          # mode reprise
 *   npx tsx scripts/097-import-elib.ts --church <slug> --file elib.sql --apply --switch --by <email>
 *
 * Options :
 *   --seller "Prénom=email"   vendeur eLib → compte de l'église (répétable ; sinon prénom historique)
 *   --purge-existing          efface la librairie d'une église jamais reprise (données de recette)
 *   --covers --by <email>     télécharge les couvertures eLib manquantes (après --apply)
 *   --report-dir <dossier>    défaut : ./reports-097 (ignoré par git)
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

if (existsSync(".env")) process.loadEnvFile(".env");
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { ImportRefused, importElib } from "../src/modules/bookshop/services/elib/apply";
import { reportMarkdown } from "../src/modules/bookshop/services/elib/map";
import { parseElib } from "../src/modules/bookshop/services/elib/parse";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const options = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []));

const CHURCH = option("--church");
const FILE = option("--file");
const APPLY = flag("--apply");
const SWITCH = flag("--switch");
const COVERS = flag("--covers");
const BY = option("--by");
const REPORT_DIR = resolve(option("--report-dir") ?? "reports-097");

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

async function userInChurch(email: string, churchId: string) {
  const user = await prisma.user.findFirst({ where: { email: email.trim().toLowerCase(), churchRoles: { some: { churchId } } }, select: { id: true, name: true } });
  if (!user) fail(`Aucun compte de l'église pour ${email}`);
  return user;
}

async function main() {
  if (!CHURCH || !FILE) fail("--church et --file sont obligatoires");
  if (SWITCH && (!APPLY || !BY)) fail("--switch exige --apply et --by <email>");
  if (COVERS && (!APPLY || !BY)) fail("--covers exige --apply et --by <email>");
  const church = await prisma.church.findFirst({ where: { OR: [{ id: CHURCH }, { slug: CHURCH }] }, select: { id: true, name: true } });
  if (!church) fail(`Église inconnue : ${CHURCH}`);

  const sellers = new Map<string, string>();
  for (const pair of options("--seller")) {
    const [name, email] = pair.split("=");
    if (!name?.trim() || !email?.trim()) fail(`--seller attend « Prénom=email » : ${pair}`);
    sellers.set(name.trim(), (await userInChurch(email, church.id)).id);
  }
  const by = BY ? await userInChurch(BY, church.id) : null;

  const data = parseElib(readFileSync(resolve(FILE), "utf8"));
  const unknownSellers = data.users.map((u) => u.name).filter((n) => !sellers.has(n));
  const mode = SWITCH ? "bascule" : APPLY ? "écriture" : "essai à blanc";
  console.log(`Reprise eLib → ${church.name} (${mode})`);

  const now = new Date();
  let result;
  try {
    result = await importElib(prisma, church.id, data, { apply: APPLY, purgeExisting: flag("--purge-existing"), sellers, switchBy: SWITCH ? by!.id : undefined, now });
  } catch (e) {
    if (e instanceof ImportRefused) fail(e.message);
    throw e;
  }

  mkdirSync(REPORT_DIR, { recursive: true });
  const stamp = now.toISOString().replace(/[:.]/g, "-");
  const md = reportMarkdown(result.report, { church: church.name, at: now.toLocaleString("fr-FR", { timeZone: "Europe/Paris" }), mode });
  writeFileSync(join(REPORT_DIR, `elib-${stamp}.md`), md);
  writeFileSync(join(REPORT_DIR, `elib-${stamp}.json`), JSON.stringify(result.report, null, 2));

  const r = result.report;
  console.log(`Contrôles : ${r.ok ? "conformes" : "en écart"} — ${r.differences.length} écart(s), ${r.anomalies.filter((a) => a.blocking).length} anomalie(s) bloquante(s), ${r.anomalies.filter((a) => !a.blocking).length} avertissement(s), ${r.rounding.length} arrondi(s)`);
  for (const d of r.differences.slice(0, 20)) console.log(`  écart : ${d}`);
  for (const a of r.anomalies.filter((x) => x.blocking)) console.log(`  bloquant : ${a.message}`);
  if (unknownSellers.length) console.log(`Vendeurs sans compte (repris en prénom historique) : ${unknownSellers.join(", ")}`);
  console.log(`Rapport : ${join(REPORT_DIR, `elib-${stamp}.md`)}`);

  if (SWITCH && !result.switched) fail("Bascule refusée : contrôles en écart (rien n'a été écrit).");
  if (result.switched) {
    const { logAudit } = await import("../src/lib/audit");
    await logAudit({ userId: by!.id, churchId: church.id, action: "UPDATE", entityType: "BookshopSettings", entityId: church.id, details: { elibSwitch: true, at: now.toISOString() } });
    console.log("✓ Bascule prononcée : la librairie est active, la reprise est verrouillée.");
  } else if (result.applied) console.log("✓ Données écrites : la librairie est en mode reprise (consultation seulement).");
  else console.log("Essai à blanc : rien n'a été écrit.");

  if (COVERS && result.applied) {
    const { setCoverFromUrl } = await import("../src/modules/bookshop/services/catalog");
    let done = 0;
    for (const c of result.covers) {
      try {
        await setCoverFromUrl(church.id, c.bookId, c.url, by!.id);
        done++;
      } catch (e) {
        console.log(`  couverture non reprise (${c.url}) : ${(e as Error).message}`);
      }
    }
    console.log(`Couvertures : ${done}/${result.covers.length} téléchargées.`);
  } else if (result.covers.length) console.log(`${result.covers.length} couverture(s) eLib à télécharger (--covers --by <email>).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
    // Couvertures et journal passent par le client partagé de l'application (@/lib/prisma),
    // dont le pool garderait le processus ouvert.
    process.exit();
  });
