/**
 * Recette — données comptables fictives dans une ou plusieurs églises : départements (créés s'il
 * en manque, sous un « Ministère central » pour une église sans ministère), demandes comptables
 * sur sept mois (tous états, versements, retards) et trésorerie complète (comptes, collectes du
 * dimanche avec chèques, remises, transferts, dépenses, budget, mois clôturés).
 *
 * **Recette et démo uniquement** : refusé si `AUTH_URL` ne désigne pas une recette, une démo ou
 * un poste local (voir `--confirm-host`). Jamais lancé par la CI ni le déploiement.
 *
 * Tout est rattaché à des comptes fictifs `@recette.invalid` (demandeurs, comptabilité, saisies) :
 * `--purge` retire exactement ces données. La trésorerie n'est créée que dans une église qui n'en
 * tient pas encore. Les départements créés restent (inoffensifs, réutilisables).
 *
 * Usage (sur le serveur, depuis le dossier de la version : `node --env-file=<.env> dist/recette-seed-finance.mjs …`,
 * en développement : `npx tsx scripts/recette-seed-finance.ts …`) :
 *   --list                                  églises, structure et données comptables présentes
 *   --church <slug> [--church <slug>…]      essai à blanc : ce qui serait créé
 *   --church <slug> --apply                 écriture
 *   --church <slug> --purge --apply         retire les données fictives de l'église
 * Options : --scale <n> (volume, défaut 1 ; 0.4 pour une petite église), --months <n> (défaut 6),
 *           --confirm-host <hôte> (accepte un AUTH_URL qui ne contient ni recette, staging, demo, ni localhost)
 */
import { existsSync } from "node:fs";
import { randomUUID } from "node:crypto";

if (existsSync(".env")) process.loadEnvFile(".env");
import { PrismaMariaDb } from "@prisma/adapter-mariadb";
import { PrismaClient, type Prisma } from "../src/generated/prisma/client";
import { DEFAULT_CATEGORIES, DEFAULT_PURPOSES } from "../src/modules/treasury/schemas";

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const options = (name: string) => args.flatMap((a, i) => (a === name && args[i + 1] ? [args[i + 1]] : []));

const APPLY = flag("--apply");
const SCALE = Number(option("--scale") ?? 1);
const MONTHS = Math.max(1, Math.min(18, Number(option("--months") ?? 6)));
const FAKE_DOMAIN = "recette.invalid";

function fail(message: string): never {
  console.error(`✗ ${message}`);
  process.exit(1);
}

/** Garde : jamais en production. */
function assertNotProduction() {
  const raw = process.env.AUTH_URL ?? process.env.NEXTAUTH_URL ?? "";
  let host = "";
  try {
    host = new URL(raw).hostname;
  } catch {
    fail("AUTH_URL absent ou invalide : impossible de vérifier qu'il s'agit d'une recette");
  }
  if (/recette|staging|demo|localhost|127\.0\.0\.1/i.test(host)) return;
  if (option("--confirm-host") === host) return;
  fail(`AUTH_URL désigne « ${host} » : refusé hors recette. Si c'est bien une recette, relancer avec --confirm-host ${host}`);
}

const prisma = new PrismaClient({ adapter: new PrismaMariaDb(process.env.DATABASE_URL!) });

// ─── Hasard reproductible (même église → mêmes données) ─────────────────────
function rng(seedText: string) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
  let a = h >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min: number, max: number) => Math.floor(min + next() * (max - min + 1)),
    pick: <T,>(list: readonly T[]) => list[Math.floor(next() * list.length)],
    chance: (p: number) => next() < p,
    amount: (min: number, max: number, step = 5) => Math.round((min + next() * (max - min)) / step) * step,
  };
}

// ─── Dates ──────────────────────────────────────────────────────────────────
const today = new Date();
const dayUtc = (y: number, m: number, d: number) => new Date(Date.UTC(y, m, d));
const noon = (d: Date) => new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 12, 0, 0);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const monthKey = (d: Date) => `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
const todayUtc = dayUtc(today.getFullYear(), today.getMonth(), today.getDate());
const startUtc = dayUtc(today.getFullYear(), today.getMonth() - MONTHS, 1);

// ─── Référentiels fictifs ───────────────────────────────────────────────────
const FLAT_DEPARTMENTS = ["Louange", "Accueil", "Son et lumière", "Médias", "Enfants", "Jeunesse", "Intercession", "Logistique", "Navette"];
const LABELS: Record<string, readonly string[]> = {
  Louange: ["Cordes de guitare et accessoires", "Location de claviers pour le concert", "Partitions et licences CCLI"],
  Accueil: ["Café et boissons de l'accueil", "Badges et supports d'accueil", "Fleurs pour l'entrée"],
  "Son et lumière": ["Câbles XLR et adaptateurs", "Piles pour les micros HF", "Réparation de la console"],
  Médias: ["Abonnement logiciel de montage", "Carte mémoire pour l'appareil photo", "Impression des flyers"],
  Enfants: ["Matériel de bricolage", "Goûters du culte des enfants", "Livres et supports de leçons"],
  Jeunesse: ["Sortie bowling des jeunes", "Repas de la soirée jeunesse", "Location de salle pour le camp"],
  Intercession: ["Huile et supports de prière", "Repas de la nuit de prière"],
  Logistique: ["Produits d'entretien", "Location de camionnette", "Petit outillage et visserie", "Rallonges électriques"],
  Navette: ["Carburant de la navette", "Péage et stationnement", "Location du minibus"],
};
const GENERIC_LABELS = ["Fournitures diverses", "Achat de matériel", "Frais de déplacement", "Repas d'équipe"];
const FIRST = ["Aline", "Brice", "Chloé", "Daniel", "Esther", "Fabrice", "Grâce", "Hervé", "Inès", "Josué", "Keren", "Luc", "Marthe", "Nathan", "Ruth", "Samuel"];
const LAST = ["Kouassi", "Mbemba", "Lefèvre", "Ndiaye", "Martin", "Tshibanda", "Bernard", "Diallo", "Moreau", "Okoro", "Petit", "Yao"];
const REJECTIONS = ["Dépense non prévue au budget du département", "Devis manquant, merci de refaire la demande avec le devis", "Doublon d'une demande déjà traitée"];

type Rand = ReturnType<typeof rng>;

async function fakeUser(slug: string, key: string, name: string) {
  const email = `${key}.${slug}@${FAKE_DOMAIN}`.toLowerCase();
  return prisma.user.upsert({ where: { email }, update: {}, create: { email, name, displayName: name }, select: { id: true, name: true } });
}

async function listChurches() {
  const churches = await prisma.church.findMany({ orderBy: { name: "asc" }, select: { id: true, name: true, slug: true } });
  for (const c of churches) {
    const [ministries, departments, requests, fakeRequests, accounts] = await Promise.all([
      prisma.ministry.count({ where: { churchId: c.id, isSystem: false } }),
      prisma.department.count({ where: { ministry: { churchId: c.id }, isSystem: false } }),
      prisma.financialRequest.count({ where: { churchId: c.id } }),
      prisma.financialRequest.count({ where: { churchId: c.id, submittedBy: { email: { endsWith: `@${FAKE_DOMAIN}` } } } }),
      prisma.treasuryAccount.count({ where: { churchId: c.id } }),
    ]);
    console.log(`${c.slug.padEnd(24)} ${c.name.padEnd(32)} ministères ${ministries}, départements ${departments}, demandes ${requests} (fictives ${fakeRequests}), comptes de trésorerie ${accounts}`);
  }
}

// ─── Départements ───────────────────────────────────────────────────────────
async function ensureDepartments(churchId: string, plan: string[]) {
  const existing = await prisma.department.findMany({
    where: { ministry: { churchId }, isSystem: false },
    select: { id: true, name: true },
  });
  if (existing.length >= 4) {
    plan.push(`départements existants réutilisés (${existing.length})`);
    return existing;
  }
  const ministries = await prisma.ministry.findMany({ where: { churchId, isSystem: false }, select: { id: true, name: true } });
  const central = ministries.find((m) => m.name === "Ministère central") ?? ministries[0];
  const missing = FLAT_DEPARTMENTS.filter((n) => !existing.some((d) => d.name === n));
  plan.push(`${central ? `ministère « ${central.name} » réutilisé` : "ministère « Ministère central » créé (église sans ministère)"} ; départements créés : ${missing.join(", ")}`);
  if (!APPLY) return [...existing, ...missing.map((name) => ({ id: `(nouveau) ${name}`, name }))];
  const ministryId = central?.id ?? (await prisma.ministry.create({ data: { churchId, name: "Ministère central" } })).id;
  const created = [];
  for (const name of missing) created.push(await prisma.department.create({ data: { name, ministryId }, select: { id: true, name: true } }));
  return [...existing, ...created];
}

// ─── Trésorerie ─────────────────────────────────────────────────────────────
interface TreasuryRefs {
  cash: string;
  safe: string;
  online: string;
}

async function seedTreasury(churchId: string, slug: string, r: Rand, actorId: string, counters: string[], plan: string[]): Promise<TreasuryRefs | null> {
  if ((await prisma.treasuryAccount.count({ where: { churchId } })) > 0) {
    plan.push("trésorerie déjà tenue : non modifiée");
    return null;
  }
  const entries: Prisma.TreasuryEntryCreateManyInput[] = [];
  const cheques: Prisma.TreasuryChequeCreateManyInput[] = [];
  const collections: Prisma.TreasuryCollectionCreateManyInput[] = [];
  const s = SCALE;

  if (APPLY) await prisma.treasuryCategory.createMany({
    data: DEFAULT_CATEGORIES.map((c, i) => ({ churchId, direction: c.direction, name: c.name, system: c.system ?? null, sortOrder: i })),
    skipDuplicates: true,
  });
  if (APPLY) await prisma.treasuryPurpose.createMany({ data: DEFAULT_PURPOSES.map((name) => ({ churchId, name })), skipDuplicates: true });
  const categories = await prisma.treasuryCategory.findMany({ where: { churchId } });
  const purposes = await prisma.treasuryPurpose.findMany({ where: { churchId } });
  const cat = (name: string) => categories.find((c) => c.name === name)?.id ?? null;
  const sys = (system: string) => categories.find((c) => c.system === system)?.id ?? null;

  const ids: TreasuryRefs = { cash: randomUUID(), safe: randomUUID(), online: randomUUID() };
  const accounts: Prisma.TreasuryAccountCreateManyInput[] = [
    { id: ids.cash, churchId, name: "Caisse", kind: "CASH", openingBalance: Math.round(350 * s), openingDate: startUtc, sortOrder: 0 },
    { id: ids.safe, churchId, name: "Coffre", kind: "OTHER", openingBalance: Math.round(1200 * s), openingDate: startUtc, sortOrder: 1 },
    { id: ids.online, churchId, name: "Dons en ligne", kind: "ONLINE", openingBalance: 0, openingDate: startUtc, sortOrder: 2 },
  ];
  const base = { churchId, createdById: actorId, updatedById: actorId };
  const entry = (e: Omit<Prisma.TreasuryEntryCreateManyInput, "churchId">) => entries.push({ ...base, id: randomUUID(), ...e });

  let chequesInHand: string[] = [];
  let cashSinceDeposit = 0;
  let ref = 1;
  for (let d = startUtc; d <= todayUtc; d = addDays(d, 1)) {
    const dow = d.getUTCDay();
    const dom = d.getUTCDate();
    if (dow === 0) {
      // Collecte du dimanche, comptée par deux personnes.
      const collectionId = randomUUID();
      collections.push({ id: collectionId, churchId, accountId: ids.cash, date: d, counter1: r.pick(counters), counter2: r.pick(counters), createdById: actorId });
      const label = `Collecte du culte du ${d.getUTCDate()}/${d.getUTCMonth() + 1}`;
      const common = { accountId: ids.cash, direction: "IN" as const, date: d, label, collectionId };
      const titheCash = r.amount(350 * s, 900 * s);
      const offeringCash = r.amount(180 * s, 450 * s);
      entry({ ...common, categoryId: cat("Dîmes"), method: "CASH", amount: titheCash });
      entry({ ...common, categoryId: cat("Offrandes"), method: "CASH", amount: offeringCash });
      cashSinceDeposit += titheCash + offeringCash;
      const chequeEntryId = randomUUID();
      const n = r.int(1, Math.max(1, Math.round(4 * s)));
      let total = 0;
      for (let i = 0; i < n; i++) {
        const id = randomUUID();
        const amount = r.amount(20, 250);
        total += amount;
        cheques.push({ id, churchId, entryId: chequeEntryId, number: String(r.int(1000000, 9999999)), amount, count: 1 });
        chequesInHand.push(id);
      }
      entries.push({ ...base, ...common, id: chequeEntryId, categoryId: cat("Dîmes"), method: "CHEQUE", amount: total });
      if (r.chance(0.3)) {
        entry({ ...common, categoryId: sys("SPECIAL_OFFERING"), purposeId: purposes.length ? r.pick(purposes).id : null, method: "CASH", amount: r.amount(60 * s, 300 * s) });
      }
    }
    if (dow === 3) {
      entry({ accountId: ids.online, direction: "IN", categoryId: cat("Offrandes"), method: "ONLINE", amount: r.amount(40 * s, 260 * s), date: d, label: "Dons en ligne de la semaine" });
    }
    if (dom === 5 && d > startUtc) {
      // Remise au compte commun : chèques en caisse et l'essentiel des espèces.
      const depositId = randomUUID();
      const cashPart = Math.round((cashSinceDeposit * 0.8) / 10) * 10;
      const chequeTotal = cheques.filter((c) => chequesInHand.includes(c.id!)).reduce((sum, c) => sum + Number(c.amount), 0);
      const reference = `${slug.slice(0, 3).toUpperCase()}-${String(ref++).padStart(4, "0")}`;
      entries.push({ ...base, id: depositId, accountId: ids.cash, kind: "DEPOSIT", direction: "OUT", categoryId: sys("DEPOSIT"), method: "CASH", amount: cashPart + chequeTotal, date: d, label: `Remise au compte commun · bordereau ${reference}`, depositRef: reference });
      for (const c of cheques) if (chequesInHand.includes(c.id!)) c.depositEntryId = depositId;
      chequesInHand = [];
      cashSinceDeposit = 0;
    }
    if (dom === 15) {
      const groupId = randomUUID();
      const amount = Math.round(250 * s / 10) * 10;
      const common = { kind: "TRANSFER" as const, method: "CASH" as const, amount, date: d, transferGroupId: groupId };
      entry({ ...common, accountId: ids.cash, direction: "OUT", label: "Transfert vers Coffre" });
      entry({ ...common, accountId: ids.safe, direction: "IN", label: "Transfert depuis Caisse" });
    }
    if (dom === 10) entry({ accountId: ids.safe, direction: "OUT", categoryId: cat("Énergie et fluides"), method: "TRANSFER", amount: r.amount(60 * s, 140 * s), date: d, label: "Facture d'électricité de la salle", thirdParty: "Fournisseur d'énergie" });
    if (dom === 18) entry({ accountId: ids.cash, direction: "OUT", categoryId: cat("Matériel et équipement"), method: "CASH", amount: r.amount(40 * s, 220 * s), date: d, label: "Petit matériel pour le culte" });
    if (dom === 22) entry({ accountId: ids.safe, direction: "OUT", categoryId: cat("Action sociale"), method: "CASH", amount: r.amount(50 * s, 200 * s), date: d, label: "Aide alimentaire ponctuelle" });
    if (dom === 28) entry({ accountId: ids.online, direction: "OUT", categoryId: cat("Missions et soutien"), method: "TRANSFER", amount: r.amount(100 * s, 300 * s), date: d, label: "Soutien missionnaire mensuel", thirdParty: "Mission partenaire" });
  }

  // Budget mensuel de l'année en cours et de la précédente.
  const budgets: Prisma.TreasuryBudgetCreateManyInput[] = [];
  const lines: [string | null, number][] = [
    [cat("Dîmes"), 2600 * s],
    [cat("Offrandes"), 1300 * s],
    [cat("Énergie et fluides"), 110 * s],
    [cat("Matériel et équipement"), 150 * s],
    [cat("Action sociale"), 120 * s],
    [cat("Missions et soutien"), 200 * s],
  ];
  for (const year of [today.getFullYear() - 1, today.getFullYear()]) {
    for (const [categoryId, amount] of lines) {
      if (!categoryId) continue;
      for (let month = 1; month <= 12; month++) budgets.push({ id: randomUUID(), churchId, year, month, categoryId, amount: Math.round(amount / 10) * 10 });
    }
  }
  // Mois clôturés : tous sauf les deux derniers.
  const closures: Prisma.TreasuryClosureCreateManyInput[] = [];
  for (let i = MONTHS; i >= 3; i--) closures.push({ churchId, month: monthKey(dayUtc(today.getFullYear(), today.getMonth() - i, 1)), closedById: actorId });

  plan.push(`trésorerie : 3 comptes, ${collections.length} collectes, ${entries.length} lignes, ${cheques.length} chèques, ${budgets.length} lignes de budget, ${closures.length} mois clôturés`);
  if (!APPLY) return ids;
  await prisma.$transaction([
    prisma.treasuryAccount.createMany({ data: accounts }),
    prisma.treasuryCollection.createMany({ data: collections }),
    prisma.treasuryEntry.createMany({ data: entries }),
    prisma.treasuryCheque.createMany({ data: cheques }),
    prisma.treasuryBudget.createMany({ data: budgets, skipDuplicates: true }),
    prisma.treasuryClosure.createMany({ data: closures, skipDuplicates: true }),
  ]);
  return ids;
}

// ─── Demandes comptables ────────────────────────────────────────────────────
async function seedRequests(
  churchId: string,
  r: Rand,
  departments: { id: string; name: string }[],
  submitters: { id: string }[],
  accountant: { id: string },
  treasury: TreasuryRefs | null,
  plan: string[]
) {
  const perMonth = Math.max(3, Math.round(8 * SCALE));
  const requests: Prisma.FinancialRequestCreateManyInput[] = [];
  const payments: Prisma.FinancialPaymentCreateManyInput[] = [];
  const counts: Record<string, number> = {};
  for (let m = MONTHS; m >= 0; m--) {
    const monthStart = dayUtc(today.getFullYear(), today.getMonth() - m, 1);
    const lastDay = m === 0 ? today.getDate() : new Date(Date.UTC(monthStart.getUTCFullYear(), monthStart.getUTCMonth() + 1, 0)).getUTCDate();
    const n = m === 0 ? Math.max(3, Math.round((perMonth * lastDay) / 30) + 2) : perMonth + r.int(-2, 2);
    for (let i = 0; i < n; i++) {
      const dept = r.chance(0.08) ? null : r.pick(departments);
      const advance = r.chance(0.35);
      const type = advance ? "BUDGET_ADVANCE" : "EXPENSE_REPORT";
      const amount = advance ? r.amount(150, 1200, 10) : r.amount(12, 380, 1);
      const created = noon(dayUtc(monthStart.getUTCFullYear(), monthStart.getUTCMonth(), r.int(1, lastDay)));
      const ageDays = (today.getTime() - created.getTime()) / 86_400_000;
      const id = randomUUID();
      const label = r.pick((dept && LABELS[dept.name]) || GENERIC_LABELS);
      let status: "SUBMITTED" | "PROCESSING" | "APPROVED" | "REJECTED" | "CANCELLED";
      const roll = r.next();
      if (ageDays < 4) status = roll < 0.7 ? "SUBMITTED" : "PROCESSING";
      else if (ageDays < 25) status = roll < 0.35 ? "SUBMITTED" : roll < 0.5 ? "PROCESSING" : roll < 0.93 ? "APPROVED" : "REJECTED";
      else status = roll < 0.82 ? "APPROVED" : roll < 0.93 ? "REJECTED" : "CANCELLED";
      counts[status] = (counts[status] ?? 0) + 1;
      const processed = status === "APPROVED" || status === "REJECTED" || status === "PROCESSING";
      const processedAt = processed ? addDays(created, r.int(1, 3)) : null;
      requests.push({
        id,
        churchId,
        departmentId: dept && !dept.id.startsWith("(nouveau)") ? dept.id : null,
        submittedById: r.pick(submitters).id,
        type,
        label,
        description: "Donnée fictive de recette.",
        amount,
        status,
        priority: r.chance(0.12) ? "URGENT" : "NORMAL",
        rejectionReason: status === "REJECTED" ? r.pick(REJECTIONS) : null,
        processedById: processed ? accountant.id : null,
        processedAt,
        createdAt: created,
        updatedAt: processedAt ?? created,
      });
      if (status !== "APPROVED") continue;
      // Plan de paiement : une tranche, ou deux pour une grosse avance.
      const split = advance && amount >= 600 && r.chance(0.5);
      const tranches = split ? [Math.round(amount / 2), amount - Math.round(amount / 2)] : [amount];
      tranches.forEach((t, k) => {
        const scheduled = addDays(processedAt!, 3 + k * 21);
        const due = scheduled.getTime() <= today.getTime();
        // Quelques versements en retard : prévus, échus et pas encore remis.
        const released = due && !(ageDays < 60 && r.chance(0.25));
        const later = addDays(scheduled, r.int(0, 2));
        const releasedAt = released ? (later > today ? today : later) : null;
        payments.push({
          id: randomUUID(),
          requestId: id,
          amount: t,
          scheduledDate: scheduled,
          releasedAt,
          releasedAmount: released ? t : null,
          releasedById: released ? accountant.id : null,
          treasuryAccountId: released && treasury && r.chance(0.4) ? treasury.cash : null,
          createdAt: processedAt!,
        });
      });
    }
  }
  plan.push(
    `demandes : ${requests.length} (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}), ${payments.length} tranches dont ${payments.filter((p) => p.releasedAt).length} versées et ${payments.filter((p) => !p.releasedAt && new Date(p.scheduledDate as Date) < today).length} en retard`
  );
  if (!APPLY) return;
  await prisma.$transaction([prisma.financialRequest.createMany({ data: requests }), prisma.financialPayment.createMany({ data: payments })]);
}

// ─── Retrait ────────────────────────────────────────────────────────────────
async function purge(church: { id: string; name: string }) {
  const fake = await prisma.user.findMany({ where: { email: { endsWith: `@${FAKE_DOMAIN}` } }, select: { id: true } });
  const fakeIds = fake.map((u) => u.id);
  const requests = await prisma.financialRequest.count({ where: { churchId: church.id, submittedById: { in: fakeIds } } });
  const realEntries = await prisma.treasuryEntry.count({ where: { churchId: church.id, NOT: { createdById: { in: fakeIds } } } });
  const fakeEntries = await prisma.treasuryEntry.count({ where: { churchId: church.id, createdById: { in: fakeIds } } });
  const purgeTreasury = fakeEntries > 0 && realEntries === 0;
  console.log(`Retrait · ${church.name} : ${requests} demandes fictives ; trésorerie ${purgeTreasury ? `retirée (${fakeEntries} lignes)` : realEntries > 0 ? "gardée (elle contient des saisies réelles)" : "absente"}`);
  if (!APPLY) return;
  await prisma.$transaction(async (tx) => {
    await tx.financialPayment.deleteMany({ where: { request: { churchId: church.id, submittedById: { in: fakeIds } } } });
    await tx.financialRequest.deleteMany({ where: { churchId: church.id, submittedById: { in: fakeIds } } });
    if (purgeTreasury) {
      await tx.financialPayment.updateMany({ where: { treasuryAccount: { churchId: church.id } }, data: { treasuryAccountId: null } });
      await tx.treasuryCheque.deleteMany({ where: { churchId: church.id } });
      await tx.treasuryEntry.deleteMany({ where: { churchId: church.id } });
      await tx.treasuryCollection.deleteMany({ where: { churchId: church.id } });
      await tx.treasuryBudget.deleteMany({ where: { churchId: church.id } });
      await tx.treasuryClosure.deleteMany({ where: { churchId: church.id } });
      await tx.treasuryAccount.deleteMany({ where: { churchId: church.id } });
    }
  });
}

async function main() {
  assertNotProduction();
  if (flag("--list")) return listChurches();
  const slugs = options("--church");
  if (slugs.length === 0) fail("--church <slug> (répétable) ou --list");
  if (!(SCALE > 0 && SCALE <= 5)) fail("--scale entre 0 et 5");
  console.log(APPLY ? "Écriture" : "Essai à blanc (ajouter --apply pour écrire)");

  for (const slug of slugs) {
    const church = await prisma.church.findFirst({ where: { OR: [{ id: slug }, { slug }] }, select: { id: true, name: true, slug: true } });
    if (!church) fail(`Église inconnue : ${slug} (voir --list)`);
    if (flag("--purge")) {
      await purge(church);
      continue;
    }
    const already = await prisma.financialRequest.count({ where: { churchId: church.id, submittedBy: { email: { endsWith: `@${FAKE_DOMAIN}` } } } });
    if (already > 0) {
      console.log(`• ${church.name} : déjà alimentée (${already} demandes fictives) — lancer d'abord --purge pour régénérer`);
      continue;
    }
    const r = rng(church.slug);
    const plan: string[] = [];
    const submitters = [];
    const people = Array.from({ length: 6 }, (_, i) => `${FIRST[(i * 5 + church.slug.length) % FIRST.length]} ${LAST[(i * 7 + church.slug.length) % LAST.length]}`);
    if (APPLY) {
      for (const [i, name] of people.entries()) submitters.push(await fakeUser(church.slug, `demandeur${i + 1}`, name));
    } else submitters.push(...people.map((_, i) => ({ id: `(fictif) demandeur${i + 1}` })));
    const accountant = APPLY ? await fakeUser(church.slug, "compta", "Comptabilité (données fictives)") : { id: "(fictif) compta" };
    const departments = await ensureDepartments(church.id, plan);
    const treasury = await seedTreasury(church.id, church.slug, r, accountant.id, people, plan);
    await seedRequests(church.id, r, departments, submitters, accountant, treasury, plan);
    console.log(`• ${church.name}\n  - ${plan.join("\n  - ")}`);
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
