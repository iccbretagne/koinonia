/**
 * Reprise de l'ancien registre de la navette en demandes comptables (décision du 2 janvier 2027).
 *
 * Chaque dépense du registre (non supprimée, et pas déjà liée à une demande : avance personnelle
 * remboursée ou note de frais ajoutée au registre) devient une demande comptable **validée et
 * archivée** du département Navette, datée du jour de la dépense, avec sa nature, son loueur, ses
 * litres, ses kilomètres et son justificatif (même fichier, jamais copié ni supprimé). Une caution
 * versée garde son suivi : rendue (ligne de restitution) ou retenue (motif) est notée comme rendue ;
 * sinon elle reste « à rendre » dans la file de la compta.
 *
 * Sans double compte : ces demandes n'ont **aucun versement** (la trésorerie ne lit que les
 * versements et les abondements du registre, inchangés) et portent `importedShuttleEntryId`, que
 * les statistiques et le rapport exécutif excluent de leurs totaux. Le script vérifie que ces
 * totaux sont identiques avant et après. Relançable : la colonne est unique, une ligne déjà reprise
 * est ignorée. Abondements, solde de départ et remboursements du loueur restent dans le registre.
 *
 * Usage (serveur : `node --env-file=<.env> dist/navette-reprise.mjs …` ; développement :
 * `npx tsx scripts/navette-reprise.ts …`) :
 *   --list                         églises avec un registre de navette et ce qui serait repris
 *   --church <slug> [--church …]   essai à blanc
 *   --church <slug> --apply        écriture
 *   --all [--apply]                toutes les églises qui ont un registre
 */
import { existsSync } from "node:fs";

if (existsSync(".env")) process.loadEnvFile(".env");
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient } from "../src/generated/prisma/client";
import { SHUTTLE_NATURE_LABELS, isShuttleNature } from "../src/modules/accounting/schemas";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const options = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []));
const APPLY = flag("--apply");

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

const euros = (n: number) => `${n.toFixed(2).replace(".", ",")} €`;
const day = (d: Date) => d.toLocaleDateString("fr-FR", { timeZone: "Europe/Paris" });

/** Totaux comptables hors reprise : doivent rester identiques. */
async function accountingTotals(churchId: string) {
  const [requests, payments] = await Promise.all([
    prisma.financialRequest.aggregate({ where: { churchId, importedShuttleEntryId: null }, _count: true, _sum: { amount: true } }),
    prisma.financialPayment.aggregate({ where: { request: { churchId } }, _count: true, _sum: { amount: true } }),
  ]);
  return `${requests._count} demandes, ${euros(Number(requests._sum.amount ?? 0))} ; ${payments._count} versements, ${euros(Number(payments._sum.amount ?? 0))}`;
}

async function plan(churchId: string) {
  const entries = await prisma.shuttleEntry.findMany({
    where: { churchId, kind: "EXPENSE", deletedAt: null, reimbursementRequestId: null, sourceRequestId: null },
    include: { returnedBy: { select: { date: true, amount: true, deletedAt: true } } },
    orderBy: { date: "asc" },
  });
  const done = new Set(
    (await prisma.financialRequest.findMany({
      where: { importedShuttleEntryId: { in: entries.map((e) => e.id) } },
      select: { importedShuttleEntryId: true },
    })).map((r) => r.importedShuttleEntryId)
  );
  return { todo: entries.filter((e) => !done.has(e.id)), already: done.size };
}

async function fallbackSubmitter(churchId: string) {
  const admin = await prisma.userChurchRole.findFirst({ where: { churchId, role: "ADMIN" }, select: { userId: true } });
  return admin?.userId ?? null;
}

async function runChurch(church: { id: string; slug: string; name: string }) {
  const dept = await prisma.department.findFirst({
    where: { function: "NAVETTE", ministry: { churchId: church.id } },
    select: { id: true, name: true },
  });
  const { todo, already } = await plan(church.id);
  console.log(`\n■ ${church.name} (${church.slug})`);
  if (todo.length === 0) {
    console.log(`  Rien à reprendre${already ? ` (${already} lignes déjà reprises)` : ""}.`);
    return;
  }
  if (!dept) {
    console.log(`  ✗ ${todo.length} dépenses à reprendre, mais aucun département de fonction Navette : créer ou désigner ce département d'abord.`);
    return;
  }
  const deposits = todo.filter((e) => e.category === "DEPOSIT");
  const open = deposits.filter((e) => !(e.returnedBy && !e.returnedBy.deletedAt) && !e.depositRetainedAt);
  const sum = todo.reduce((s, e) => s + Math.abs(Number(e.amount)), 0);
  console.log(`  ${todo.length} dépenses (${euros(sum)}) vers « ${dept.name} »${already ? `, ${already} déjà reprises` : ""}`);
  console.log(`  ${deposits.length} cautions, dont ${open.length} encore à rendre`);
  console.log(`  ${todo.filter((e) => e.receiptKey).length} justificatifs rattachés`);
  if (!APPLY) return;

  const before = await accountingTotals(church.id);
  const fallback = await fallbackSubmitter(church.id);
  let created = 0;
  let skipped = 0;
  for (const e of todo) {
    const submittedById = e.createdById ?? fallback;
    if (!submittedById) { skipped++; continue; }
    const nature = isShuttleNature(e.category) ? e.category : "OTHER";
    const amount = Math.abs(Number(e.amount));
    const returned = e.returnedBy && !e.returnedBy.deletedAt ? e.returnedBy : null;
    const deposit = nature === "DEPOSIT"
      ? returned
        ? { depositReturnedAt: returned.date, depositReturnedAmount: Math.abs(Number(returned.amount)), depositReturnNote: "Restitution reprise du registre de la navette" }
        : e.depositRetainedAt
          ? { depositReturnedAt: e.depositRetainedAt, depositReturnedAmount: 0, depositReturnNote: e.depositRetainedNote ?? "Retenue par le loueur" }
          : {}
      : {};
    await prisma.financialRequest.create({
      data: {
        churchId: church.id,
        departmentId: dept.id,
        submittedById,
        type: "EXPENSE_REPORT",
        label: (e.label || `${SHUTTLE_NATURE_LABELS[nature]}${e.vendor ? ` — ${e.vendor}` : ""}`).slice(0, 200),
        description: `Repris du registre de la navette (dépense du ${day(e.date)}).`,
        amount,
        status: "APPROVED",
        processedAt: e.createdAt,
        createdAt: e.date,
        archivedAt: new Date(),
        shuttleNature: nature,
        shuttleVendor: e.vendor?.slice(0, 100) ?? null,
        shuttleLiters: e.liters === null ? null : Number(e.liters),
        shuttleKm: e.kilometers,
        importedShuttleEntryId: e.id,
        ...deposit,
        ...(e.receiptKey
          ? { attachments: { create: { churchId: church.id, s3Key: e.receiptKey, filename: e.receiptName ?? "justificatif", mimeType: e.receiptMime ?? "application/octet-stream", size: e.receiptSize ?? 0 } } }
          : {}),
      },
    });
    created++;
  }
  const after = await accountingTotals(church.id);
  console.log(`  ✓ ${created} demandes créées${skipped ? `, ${skipped} ignorées (ni auteur ni Admin)` : ""}`);
  console.log(`  Totaux comptables avant : ${before}`);
  console.log(`  Totaux comptables après : ${after}`);
  if (before !== after) {
    console.error("  ✗ Les totaux ont changé : à examiner avant toute suite.");
    process.exitCode = 1;
  }
}

async function main() {
  const slugs = options("--church");
  const withRegistry = await prisma.church.findMany({
    where: { shuttleEntries: { some: { kind: "EXPENSE" } }, ...(slugs.length ? { slug: { in: slugs } } : {}) },
    select: { id: true, slug: true, name: true },
    orderBy: { name: "asc" },
  });
  if (!flag("--list") && !flag("--all") && slugs.length === 0) {
    console.log("Préciser --list, --all ou --church <slug>.");
    return;
  }
  if (slugs.length && withRegistry.length === 0) console.log("Aucune de ces églises n'a de dépense dans le registre de la navette.");
  console.log(APPLY ? "Écriture." : "Essai à blanc : rien n'est écrit (ajouter --apply).");
  for (const church of withRegistry) await runChurch(church);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
