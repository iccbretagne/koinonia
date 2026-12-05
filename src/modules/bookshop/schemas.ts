import { z } from "zod";
import type { BookshopAdjustmentReason, BookshopBuyerAge, BookshopBuyerGender, BookshopCashChannel, BookshopCashMovementType, BookshopOriginKind, BookshopPaymentMethod, BookshopReservationSource, BookshopReservationStatus } from "@/generated/prisma/enums";

/**
 * Schémas purs de la librairie (spec 097), partagés par les contrats d'API (ADR-0023) et les
 * écrans. Les montants se saisissent en euros (deux décimales au plus).
 */

/** Retire les « / » finaux d'une adresse (sans expression régulière : aucun retour arrière). */
function trimTrailingSlashes(v: string): string {
  let end = v.length;
  while (end > 0 && v[end - 1] === "/") end--;
  return v.slice(0, end);
}

export const ORIGIN_KINDS = ["OWN", "CONSIGNMENT"] as const satisfies readonly BookshopOriginKind[];
export const ORIGIN_KIND_LABEL: Record<BookshopOriginKind, string> = {
  OWN: "Fonds propre",
  CONSIGNMENT: "Dépôt-vente",
};

export const ADJUSTMENT_REASONS = ["DAMAGE", "LOSS", "GIFT", "INVENTORY", "CORRECTION"] as const satisfies readonly BookshopAdjustmentReason[];
export const ADJUSTMENT_REASON_LABEL: Record<BookshopAdjustmentReason, string> = {
  DAMAGE: "Casse",
  LOSS: "Perte",
  GIFT: "Don",
  INVENTORY: "Inventaire",
  CORRECTION: "Correction",
};

const text = (max: number) => z.string().trim().max(max);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((v) => (v ? v : null));
const euros = z
  .number()
  .finite()
  .min(0)
  .max(100_000)
  .transform((v) => Math.round(v * 100) / 100);
const percent = z.number().finite().min(0).max(100);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Date attendue au format AAAA-MM-JJ");
const id = z.string().min(1).max(64);

/** Code-barres, ISBN ou code interne : lettres, chiffres, tirets et espaces (retirés). */
/** Forme comparable d'un code-barres saisi ou scanné (espaces et tirets retirés, majuscules). */
export const normalizeBookCode = (v: string) => v.trim().replace(/[\s-]/g, "").toUpperCase();

/**
 * Livres qui portent ce code. Un code peut être partagé (erreur ou choix d'éditeur, comme dans
 * eLib) : le catalogue l'accepte en avertissant, la caisse et le scanner demandent lequel.
 */
export function booksWithCode<T extends { id: string; code: string | null }>(books: readonly T[], raw: string, exceptId?: string): T[] {
  const code = normalizeBookCode(raw);
  if (!code) return [];
  return books.filter((b) => b.id !== exceptId && b.code !== null && normalizeBookCode(b.code) === code);
}

/**
 * Tome d'un livre (lot 8e) : un numéro s'affiche « Tome 2 », une édition telle quelle (« AT+NT »,
 * « Junior », « Workbook »).
 */
export function bookVolumeLabel(volume: string | null | undefined): string | null {
  const v = volume?.trim();
  if (!v) return null;
  return /^\d+$/.test(v) ? `Tome ${v}` : v;
}

/** Titre d'un livre pour un texte (vente, statistique, export, email) : suivi du tome. */
export function bookFullTitle(book: { readonly title: string; readonly volume?: string | null }): string {
  const label = bookVolumeLabel(book.volume);
  return label ? `${book.title} — ${label}` : book.title;
}

type Searchable = {
  readonly title: string;
  readonly series?: string | null;
  readonly volume?: string | null;
  readonly author?: string | null;
  readonly publisher?: string | null;
  readonly code?: string | null;
};

/** Forme comparable d'un texte de recherche : minuscules, sans accents ni espaces doublés. */
const folded = (v: string) =>
  v
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

/**
 * Recherche d'un livre (lot 8e), commune à tous les écrans : titre, série, tome (« Tome 2 »
 * compris, exact : « tome 1 » ne trouve pas « Tome 12 »), auteur, éditeur ou code (entier, ou un morceau d'au moins 4 caractères). Chaque mot
 * saisi doit se retrouver quelque part.
 */
export function bookMatches(book: Searchable, query: string): boolean {
  let q = folded(query);
  // « tome 2 » vise ce tome-là, pas « Tome 12 » ni un 2 ailleurs dans le titre ou la série.
  const tome = /(?:^| )tome (\d+)(?= |$)/.exec(q);
  if (tome) {
    const label = bookVolumeLabel(book.volume);
    if (!label || folded(label) !== `tome ${tome[1]}`) return false;
    q = q.replace(tome[0], " ");
  }
  const words = q.split(" ").filter(Boolean);
  if (!words.length) return true;
  const code = book.code ? normalizeBookCode(book.code) : "";
  const hay = folded([book.title, book.series, bookVolumeLabel(book.volume), book.author, book.publisher].filter(Boolean).join(" "));
  const whole = normalizeBookCode(query);
  if (code && whole && code === whole) return true;
  // Un morceau de code ne compte qu'à partir de 4 caractères (« 3 » ne doit pas trouver tous les ISBN).
  return words.every((w) => hay.includes(w) || (code !== "" && w.length >= 4 && code.includes(w.toUpperCase())));
}

export const bookCodeSchema = z
  .string()
  .trim()
  .max(40)
  .transform(normalizeBookCode)
  .refine((v) => /^[0-9A-Z]{0,32}$/.test(v), "Code invalide (lettres et chiffres, 32 au plus)");

export const originInputSchema = z.object({
  name: text(120).min(1, "Nom obligatoire"),
  kind: z.enum(ORIGIN_KINDS),
  reversePct: percent,
  priority: z.number().int().min(1).max(99),
});
export const originUpdateSchema = originInputSchema.partial().extend({ archived: z.boolean().optional() });
export type OriginInput = z.infer<typeof originInputSchema>;
export type OriginUpdate = z.infer<typeof originUpdateSchema>;

export const bookInputSchema = z.object({
  code: bookCodeSchema.nullish().transform((v) => (v ? v : null)),
  title: text(255).min(1, "Titre obligatoire"),
  subtitle: optionalText(255),
  series: optionalText(120),
  /** « Tome 2 » saisi en entier est rangé « 2 » ; une édition (« AT+NT ») telle quelle. */
  volume: optionalText(20).transform((v) => (v ? v.replace(/^tome\s+(?=\d+$)/i, "") : null)),
  author: optionalText(255),
  publisher: optionalText(120),
  category: optionalText(60),
  description: optionalText(5000),
  price: euros,
  minStock: z.number().int().min(0).max(9999),
  isPack: z.boolean(),
});
export const bookUpdateSchema = bookInputSchema.partial().extend({ active: z.boolean().optional() });
export type BookInput = z.infer<typeof bookInputSchema>;
export type BookUpdate = z.infer<typeof bookUpdateSchema>;

export const packInputSchema = z.object({
  items: z
    .array(z.object({ bookId: id, quantity: z.number().int().min(1).max(99) }))
    .max(50)
    .refine((items) => new Set(items.map((i) => i.bookId)).size === items.length, "Un livre apparaît deux fois"),
});
export type PackInput = z.infer<typeof packInputSchema>;

export const coverUrlSchema = z.object({ url: z.string().url().max(2000) });

export const receiptInputSchema = z.object({
  bookId: id,
  originId: id,
  date: isoDate,
  quantity: z.number().int().min(1).max(100_000),
  unitCost: euros.nullish().transform((v) => (v === undefined ? null : v)),
  note: optionalText(500),
});
export type ReceiptInput = z.infer<typeof receiptInputSchema>;

/** Lien vers une pièce externe (Metanoia) : https seulement ; vide = aucun lien. */
const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .url("Adresse invalide")
  .refine((u) => u.startsWith("https://"), "Adresse https attendue")
  .nullish()
  .or(z.literal(""))
  .transform((v) => (v ? v : null));

/** Lot de réapprovisionnement (lot 8c) : une origine, une date, plusieurs livres distincts. */
export const receiptBatchInputSchema = z.object({
  originId: id,
  date: isoDate,
  label: z.string().trim().min(1, "Nom du lot requis").max(120),
  externalRef: optionalText(100),
  externalUrl: httpsUrl,
  note: optionalText(500),
  lines: z
    .array(
      z.object({
        bookId: id,
        quantity: z.number().int().min(1).max(100_000),
        unitCost: euros.nullish().transform((v) => (v === undefined ? null : v)),
      })
    )
    .min(1, "Au moins un livre")
    .max(200)
    .refine((l) => new Set(l.map((x) => x.bookId)).size === l.length, "Un livre ne figure qu'une fois dans un lot"),
});
export type ReceiptBatchInput = z.infer<typeof receiptBatchInputSchema>;

/** Le lot se complète ensuite (nom, note, Metanoia remplacés) ; livres et quantités figés. */
export const receiptBatchUpdateSchema = z.object({
    label: z.string().trim().min(1, "Nom du lot requis").max(120),
    externalRef: optionalText(100),
    externalUrl: httpsUrl,
    note: optionalText(500),
});
export type ReceiptBatchUpdate = z.infer<typeof receiptBatchUpdateSchema>;

export const adjustmentInputSchema = z.object({
  bookId: id,
  originId: id,
  delta: z
    .number()
    .int()
    .min(-100_000)
    .max(100_000)
    .refine((v) => v !== 0, "La quantité ne peut pas être nulle"),
  reason: z.enum(ADJUSTMENT_REASONS),
  note: optionalText(500),
});
export type AdjustmentInput = z.infer<typeof adjustmentInputSchema>;

export const adjustmentReviewSchema = z.object({
  decision: z.enum(["apply", "reject"]),
  note: optionalText(500),
});
export type AdjustmentReview = z.infer<typeof adjustmentReviewSchema>;

export const inventoryInputSchema = z.object({
  counts: z
    .array(z.object({ bookId: id, originId: id, counted: z.number().int().min(0).max(100_000) }))
    .min(1)
    .max(2000),
  note: optionalText(500),
});
export type InventoryInput = z.infer<typeof inventoryInputSchema>;

export const publisherSiteInputSchema = z.object({
  publisher: text(120).min(1, "Éditeur obligatoire"),
  url: z
    .string()
    .trim()
    .url()
    .max(255)
    .refine((v) => v.startsWith("https://"), "Adresse en https uniquement")
    .transform(trimTrailingSlashes),
  active: z.boolean().default(true),
});
export const publisherSiteUpdateSchema = publisherSiteInputSchema.partial();
export type PublisherSiteInput = z.infer<typeof publisherSiteInputSchema>;

// ─── Caisse (lot 3) ───────────────────────────────────────────────────────────

export const PAYMENT_METHODS = ["CASH", "CARD", "WERO", "CHECK", "TRANSFER", "OTHER"] as const satisfies readonly BookshopPaymentMethod[];
export const PAYMENT_METHOD_LABEL: Record<BookshopPaymentMethod, string> = {
  CASH: "Espèces",
  CARD: "Carte",
  WERO: "Wero",
  CHECK: "Chèque",
  TRANSFER: "Virement",
  OTHER: "Autre",
};
export const BUYER_GENDERS = ["FEMALE", "MALE", "COUPLE"] as const satisfies readonly BookshopBuyerGender[];
export const BUYER_GENDER_LABEL: Record<BookshopBuyerGender, string> = { FEMALE: "Femme", MALE: "Homme", COUPLE: "Couple" };
/** Tranches d'âge d'eLib, proposées par la caisse (lot 8b). */
export const BUYER_AGES = ["UNDER_18", "YOUNG_ADULT", "ADULT", "OVER_65"] as const satisfies readonly BookshopBuyerAge[];
export type BuyerAgeGroup = (typeof BUYER_AGES)[number];
export const BUYER_AGE_LABEL: Record<BookshopBuyerAge, string> = {
  UNDER_18: "Enfant / Ado",
  YOUNG_ADULT: "Jeune adulte",
  ADULT: "Adulte",
  OVER_65: "Senior",
  // Tranches chiffrées des premiers lots, plus proposées : rangées par `buyerAgeGroup`.
  AGE_18_25: "18–25 ans",
  AGE_26_35: "26–35 ans",
  AGE_36_50: "36–50 ans",
  AGE_51_65: "51–65 ans",
};
/** Tranche d'eLib d'une valeur enregistrée (les tranches chiffrées y sont rangées). */
export function buyerAgeGroup(age: BookshopBuyerAge | null): BuyerAgeGroup | null {
  if (!age) return null;
  if (age === "AGE_18_25") return "YOUNG_ADULT";
  if (age === "AGE_26_35" || age === "AGE_36_50" || age === "AGE_51_65") return "ADULT";
  return age;
}

/** Moments de service proposés par la caisse, comme dans eLib (lot 8b). */
export const SERVICE_MOMENTS = ["1er Culte", "2e Culte", "Occasion spéciale", "En semaine / Autre"] as const;
/** Libellé d'un moment absent (vente sans moment, ou reprise d'eLib sans moment). */
export const NO_MOMENT = "En semaine / Autre";

/**
 * Moments proposés à la caisse : la liste par défaut, où chaque moment est remplacé par la
 * variante que l'église emploie déjà (« 1er Culte (Principal) » repris d'eLib), puis les autres
 * moments déjà employés, du plus fréquent au moins fréquent. Les ventes saisies dans Koinonia
 * gardent ainsi le libellé des ventes reprises, et le tableau de bord ne les sépare pas.
 * `used` : moments déjà employés, triés par fréquence décroissante.
 */
export function momentChoices(used: readonly string[]): string[] {
  const norm = (v: string) => v.trim().toLocaleLowerCase("fr");
  const taken = new Set<string>();
  const out: string[] = [];
  for (const d of SERVICE_MOMENTS) {
    const variant = used.find((u) => !taken.has(u) && norm(u).startsWith(norm(d))) ?? d;
    taken.add(variant);
    out.push(variant);
  }
  for (const u of used) {
    if (taken.has(u) || !u.trim()) continue;
    taken.add(u);
    out.push(u);
  }
  return out;
}

const payments = z
  .array(z.object({ method: z.enum(PAYMENT_METHODS), amount: euros.refine((v) => v > 0, "Montant positif attendu") }))
  .min(1, "Au moins un règlement")
  .max(6);

export const sessionOpenSchema = z.object({
  openingCash: euros,
  eventId: id.nullish().transform((v) => v ?? null),
});
export const sessionCloseSchema = z.object({ countedCash: euros, reason: optionalText(500) });

/** Profil de l'acheteur, facultatif et sans nom : ne sert qu'aux statistiques. */
const buyerProfile = {
  buyerGender: z.enum(BUYER_GENDERS).nullish().transform((v) => v ?? null),
  buyerAge: z.enum(BUYER_AGES).nullish().transform((v) => v ?? null),
  buyerStar: z.boolean().nullish().transform((v) => v ?? null),
};

export const saleInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  lines: z
    .array(z.object({ bookId: id, quantity: z.number().int().min(1).max(999), discountPct: percent.default(0) }))
    .min(1, "Panier vide")
    .max(100),
  payments,
  ...buyerProfile,
  moment: optionalText(60),
  note: optionalText(500),
  /** Remise d'une réservation (lot 5) : la vente la passe « Remise » dans la même transaction. */
  reservationId: id.nullish().transform((v) => v ?? null),
});

export const refundInputSchema = z.object({
  idempotencyKey: z.string().uuid(),
  lines: z.array(z.object({ lineId: id, quantity: z.number().int().min(1).max(999) })).min(1).max(100),
  method: z.enum(PAYMENT_METHODS),
  note: optionalText(500),
});

export type SessionOpenInput = z.infer<typeof sessionOpenSchema>;
export type SessionCloseInput = z.infer<typeof sessionCloseSchema>;
export type SaleInput = z.infer<typeof saleInputSchema>;
export type RefundInput = z.infer<typeof refundInputSchema>;

// ─── Lot 4 : trésorerie de la librairie et statistiques ─────────────────────────

export const CASH_CHANNELS = ["CASH", "WERO"] as const satisfies readonly BookshopCashChannel[];
export const CASH_CHANNEL_LABEL: Record<BookshopCashChannel, string> = { CASH: "Espèces", WERO: "Wero" };
export const MOVEMENT_TYPES = ["REMIT", "TOP_UP"] as const satisfies readonly BookshopCashMovementType[];
export const MOVEMENT_TYPE_LABEL: Record<BookshopCashMovementType, string> = { REMIT: "Remise", TOP_UP: "Apport" };
export const SETTLEMENT_METHODS = ["CASH", "WERO", "TRANSFER", "CHECK", "OTHER"] as const satisfies readonly BookshopPaymentMethod[];

const positive = euros.refine((v) => v > 0, "Le montant doit être positif");

/** Reversement à une origine ; `treasuryAccountId` = payé depuis un compte de l'église. */
export const settlementSchema = z.object({
  originId: id,
  date: isoDate,
  amount: positive,
  method: z.enum(SETTLEMENT_METHODS),
  treasuryAccountId: id.nullish().transform((v) => v ?? null),
  note: optionalText(500),
});
export type SettlementInput = z.infer<typeof settlementSchema>;

/** Remise (sort de la librairie, `treasuryAccountId` = remise sur ce compte) ou apport. */
export const cashMovementSchema = z
  .object({
    date: isoDate,
    type: z.enum(MOVEMENT_TYPES),
    channel: z.enum(CASH_CHANNELS),
    amount: positive,
    treasuryAccountId: id.nullish().transform((v) => v ?? null),
    note: optionalText(500),
  })
  .refine((m) => m.type === "REMIT" || !m.treasuryAccountId, { message: "Seule une remise entre dans un compte de l'église", path: ["treasuryAccountId"] });
export type CashMovementInput = z.infer<typeof cashMovementSchema>;

/** Lien Metanoia du jour (repris d'eLib) : tout vide ⇒ supprimé. */
export const dailySyncSchema = z.object({
  externalRef: optionalText(100),
  externalUrl: httpsUrl,
  note: optionalText(500),
});
export type DailySyncInput = z.infer<typeof dailySyncSchema>;

/** Période des statistiques (incluse) ; défaut : 30 derniers jours. */
export const statsQuerySchema = z
  .object({ du: isoDate.optional(), au: isoDate.optional() })
  .refine((q) => !q.du || !q.au || q.du <= q.au, { message: "Période invalide", path: ["au"] });
export type StatsQuery = z.infer<typeof statsQuerySchema>;

// ─── Lot 5 : réservations et vitrine publique ─────────────────────────────────

export const RESERVATION_STATUSES = ["PENDING", "READY", "SERVED", "CANCELLED"] as const satisfies readonly BookshopReservationStatus[];
export const RESERVATION_STATUS_LABEL: Record<BookshopReservationStatus, string> = {
  PENDING: "En attente",
  READY: "Disponible",
  SERVED: "Remise",
  CANCELLED: "Annulée",
};
export const RESERVATION_SOURCE_LABEL: Record<BookshopReservationSource, string> = { COUNTER: "Comptoir", ONLINE: "Vitrine" };
/** Conservation des données d'une réservation close, en jours (spec 097). */
export const RESERVATION_RETENTION_DAYS = 365;

const reservationLines = z
  .array(z.object({ bookId: id, quantity: z.number().int().min(1).max(20) }))
  .min(1, "Au moins un livre")
  .max(20, "20 livres au plus");
const customerName = z.string().trim().min(1, "Nom requis").max(120);
const email = z
  .string()
  .trim()
  .max(254)
  .nullish()
  .transform((v) => v || null)
  .refine((v) => v === null || z.string().email().safeParse(v).success, "Email invalide");
const phone = z
  .string()
  .trim()
  .max(40)
  .nullish()
  .transform((v) => v || null);

/** Réservation prise au comptoir : un email ou un téléphone. */
export const reservationInputSchema = z
  .object({ customerName, email, phone, note: optionalText(1000), lines: reservationLines })
  .refine((v) => v.email || v.phone, { message: "Un email ou un téléphone", path: ["phone"] });
export type ReservationInput = z.infer<typeof reservationInputSchema>;

/** Réservation depuis la vitrine : email obligatoire, consentement explicite, anti-robot. */
export const publicReservationSchema = z.object({
  customerName,
  email: z.string().trim().email("Email invalide").max(254),
  phone,
  note: optionalText(1000),
  lines: reservationLines,
  consent: z.literal(true, { error: "Consentement requis" }),
  turnstileToken: z.string().min(1).max(4096),
});
export type PublicReservationInput = z.infer<typeof publicReservationSchema>;

export const reservationUpdateSchema = z.object({
  status: z.enum(["PENDING", "READY", "CANCELLED"]).optional(),
  note: optionalText(1000).optional(),
});
export type ReservationUpdate = z.infer<typeof reservationUpdateSchema>;

export const reservationQuerySchema = z.object({ status: z.enum(RESERVATION_STATUSES).optional() });

export const storefrontSettingsSchema = z.object({
  storefrontEnabled: z.boolean(),
  storefrontIntro: optionalText(2000),
  /** Lot 7 : seuil unique « stock faible » montré aux églises invitées. */
  lowStockThreshold: z.number().int().min(0).max(1000).optional(),
});
export type StorefrontSettingsInput = z.infer<typeof storefrontSettingsSchema>;

// ─── Lot 6 : scanner sur téléphone ────────────────────────────────────────────

export const basketLinesSchema = z
  .array(z.object({ bookId: id, quantity: z.number().int().min(1).max(999) }))
  .min(1, "Panier vide")
  .max(100);
/** Panier du téléphone : livres et, si le vendeur l'a noté, le profil de l'acheteur (repris à l'encaissement). */
export const basketInputSchema = z.object({ lines: basketLinesSchema, ...buyerProfile });
export type BasketInput = z.infer<typeof basketInputSchema>;

// ─── Lot 7 : partage du catalogue et commandes entre églises (ADR-0036) ───────

export const ORDER_STATUSES = ["DRAFT", "SENT", "RECEIVED", "PREPARING", "READY", "DELIVERED", "SETTLED", "CANCELLED"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABEL: Record<OrderStatus, string> = {
  DRAFT: "Brouillon",
  SENT: "Envoyée",
  RECEIVED: "Reçue",
  PREPARING: "En préparation",
  READY: "Prête",
  DELIVERED: "Remise à l'église",
  SETTLED: "Réglée",
  CANCELLED: "Annulée",
};
/** Statuts où l'église invitée peut encore annuler. */
export const ORDER_CANCELLABLE: readonly OrderStatus[] = ["DRAFT", "SENT", "RECEIVED", "PREPARING"];
export const ORDER_RETENTION_DAYS = 365;

export type Availability = "available" | "low" | "on_order";
export const AVAILABILITY_LABEL: Record<Availability, string> = { available: "Disponible", low: "Stock faible", on_order: "Sur commande" };

/** Disponibilité indicative : jamais la quantité (seuil unique du fournisseur). */
export function availabilityOf(stock: number, threshold: number): Availability {
  if (stock <= 0) return "on_order";
  return stock <= threshold ? "low" : "available";
}

/** Libellé lu par le fournisseur : prénom et initiale du nom (« Marie D. »). */
export function bagLabel(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Sachet";
  const first = parts[0].slice(0, 40);
  const last = parts.length > 1 ? parts[parts.length - 1] : "";
  return last ? `${first} ${last[0].toUpperCase()}.` : first;
}

export const shareInputSchema = z.object({ clientChurchId: id });

export const orderInputSchema = z.object({
  supplierChurchId: id,
  note: optionalText(1000),
  bags: z
    .array(
      z.object({
        fullName: z.string().trim().min(1, "Nom du fidèle requis").max(200),
        phone: z.string().trim().max(40).nullish().transform((v) => v || null),
        lines: z.array(z.object({ bookId: id, quantity: z.number().int().min(1).max(99) })).min(1, "Sachet vide").max(50),
      })
    )
    .min(1, "Au moins un sachet")
    .max(200),
});
export type OrderInput = z.infer<typeof orderInputSchema>;
export const orderUpdateSchema = orderInputSchema.omit({ supplierChurchId: true });
export type OrderUpdate = z.infer<typeof orderUpdateSchema>;

export const orderClientActionSchema = z.object({ action: z.enum(["send", "cancel"]) });
export const orderSupplyActionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("receive") }),
  z.object({ action: z.literal("prepare") }),
  z.object({ action: z.literal("unavailable"), lines: z.array(z.object({ lineId: id, unavailable: z.number().int().min(0).max(99) })).min(1).max(2000) }),
  z.object({ action: z.literal("ready") }),
  z.object({ action: z.literal("deliver") }),
  z.object({ action: z.literal("settle"), method: z.enum(PAYMENT_METHODS) }),
]);
export type OrderSupplyAction = z.infer<typeof orderSupplyActionSchema>;


// ─── Lot 8a : complétude des fiches (vue gestionnaire) ────────────────────────

/** Manques d'une fiche du catalogue, repris des filtres de complétude d'eLib. */
export const COMPLETENESS_GAPS = ["isbn", "cover", "author", "description", "price"] as const;
export type CompletenessGap = (typeof COMPLETENESS_GAPS)[number];
export const COMPLETENESS_GAP_LABEL: Record<CompletenessGap, string> = {
  isbn: "Sans ISBN",
  cover: "Sans couverture",
  author: "Sans auteur ni éditeur",
  description: "Sans résumé",
  price: "Prix à 0 €",
};

/** ISBN-10 ou ISBN-13 (978/979), une fois tirets et espaces retirés. */
export function isIsbn(code: string | null | undefined): boolean {
  const c = (code ?? "").replace(/[\s-]/g, "").toUpperCase();
  return /^97[89]\d{10}$/.test(c) || /^\d{9}[\dX]$/.test(c);
}

/**
 * Ce qui manque à une fiche. Un pack n'a ni ISBN ni auteur à renseigner : seuls couverture,
 * résumé et prix comptent pour lui.
 */
export function bookCompleteness(b: { code: string | null; hasCover: boolean; author: string | null; publisher: string | null; description: string | null; price: number; isPack: boolean }): CompletenessGap[] {
  const gaps: CompletenessGap[] = [];
  if (!b.isPack && !isIsbn(b.code)) gaps.push("isbn");
  if (!b.hasCover) gaps.push("cover");
  if (!b.isPack && !b.author?.trim() && !b.publisher?.trim()) gaps.push("author");
  if (!b.description?.trim()) gaps.push("description");
  if (b.price <= 0) gaps.push("price");
  return gaps;
}
