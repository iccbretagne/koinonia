import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { untrustedName, untrustedText } from "@/core/assistant";
import { canMediaReview, canMediaUpload, canMediaView, hasChurchPermission } from "@/lib/auth";
import { ApiError } from "@/lib/api-utils";
import { logAudit, withAuditContext } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { paths } from "@/lib/paths";
import { consumeConfirmation, createConfirmation, publicOrigin } from "@/modules/mcp";
import {
  IMPORT_PHOTOS_SCRIPT_PATH,
  IMPORT_TICKET_MAX_FILES,
  IMPORT_TICKET_TTL_MS,
  createImportTicket,
  createMediaEvent,
  findDuplicateMediaEvents,
  getImportTicket,
  importStatus,
  mediaEventDayKey,
  parisDayRange,
  revokeImportTicket,
  type ImportTicketState,
} from "@/modules/media";
import { formatDay, formatTime } from "../../assistant/_data/common";
import {
  CHANGED,
  EXPIRED,
  confirmInput,
  day,
  fingerprint,
  previewText,
  refusal,
  type ActionContext,
  type ActionResult,
  type McpActionDef,
} from "./common";

/**
 * Photos d'événements (spec 095, ADR-0035) : créer des événements médias, ouvrir un ticket
 * d'import pour le script de la personne, le révoquer, suivre l'import. Mêmes droits que les
 * écrans médias, dans l'église de la connexion ; aucune photo ne transite par l'assistant.
 */

export const MAX_MEDIA_EVENTS = 20;
const NOT_ALLOWED = "Vous n'avez pas ce droit dans Koinonia pour cette église.";
const NOT_IMPORTER =
  "Ouvrir un ticket d'import demande, dans cette église, à la fois le droit d'envoyer et celui de valider des photos (équipe Photos ou administration). Le Secrétariat et la Communication peuvent envoyer des photos depuis l'écran, mais pas ouvrir de ticket.";
const EVENT_NOT_FOUND = "Événement médias introuvable dans cette église (voir media_events).";
const STATE_LABEL: Record<ImportTicketState, string> = {
  ACTIVE: "actif",
  EXPIRED: "expiré",
  EXHAUSTED: "épuisé",
  REVOKED: "révoqué",
};

type Rights = { view: boolean; upload: boolean; review: boolean };
async function rights(ctx: ActionContext): Promise<Rights> {
  const [view, upload, review] = await Promise.all([
    canMediaView(ctx.session, ctx.churchId, "PHOTOS"),
    canMediaUpload(ctx.session, ctx.churchId, "PHOTOS"),
    canMediaReview(ctx.session, ctx.churchId, "PHOTOS"),
  ]);
  return { view, upload, review };
}
type Right = "view" | "upload" | "import";
const has = (r: Rights, right: Right) => (right === "import" ? r.upload && r.review : r[right]);

const PREDICATE = { view: "mediaPhotosViewer", upload: "mediaPhotosUploader", import: "mediaPhotosImporter" } as const;
const available = (right: Right) => (viewer: ActionContext["viewer"]) =>
  viewer.modules.includes("media") && viewer.predicates.includes(PREDICATE[right]);

const failure = (error: unknown) => (error instanceof ApiError ? untrustedText(error.message, 300) : null);

// ─── Paire aperçu / confirmation ─────────────────────────────────────────────

interface PairSpec<I extends z.ZodObject<z.ZodRawShape>, P> {
  action: string;
  right: Right;
  description: string;
  confirmDescription: string;
  input: I;
  refused?: string;
  prepare: (input: z.infer<I>, ctx: ActionContext) => Promise<{ lines: string[]; payload: P } | string>;
  /** État comparé entre l'aperçu et la confirmation : changé ⇒ `CHANGED`, rien n'est fait. */
  state: (payload: P, ctx: ActionContext) => Promise<unknown>;
  execute: (payload: P, ctx: ActionContext) => Promise<ActionResult>;
}

function pair<I extends z.ZodObject<z.ZodRawShape>, P>(p: PairSpec<I, P>): McpActionDef[] {
  type Stored = { churchId: string; payload: P; fp: string };
  const refused = p.refused ?? NOT_ALLOWED;

  async function preview(input: z.infer<I>, ctx: ActionContext): Promise<ActionResult> {
    if (!has(await rights(ctx), p.right)) return refusal(refused);
    const prepared = await p.prepare(input, ctx);
    if (typeof prepared === "string") return refusal(prepared);
    const stored: Stored = { churchId: ctx.churchId, payload: prepared.payload, fp: fingerprint(await p.state(prepared.payload, ctx)) };
    const { token, expiresAt } = await createConfirmation(ctx.grantId, p.action, stored as unknown as Prisma.InputJsonValue);
    return {
      text: previewText(prepared.lines, token),
      structured: { done: false, action: p.action, confirmation: token, expiresAt: expiresAt.toISOString() },
    };
  }

  async function confirm(input: z.infer<typeof confirmInput>, ctx: ActionContext): Promise<ActionResult> {
    const stored = (await consumeConfirmation(ctx.grantId, p.action, input.confirmation, new Date(), { erase: true })) as Stored | null;
    if (!stored || stored.churchId !== ctx.churchId) return refusal(EXPIRED);
    if (!has(await rights(ctx), p.right)) return refusal(refused);
    if (fingerprint(await p.state(stored.payload, ctx)) !== stored.fp) return refusal(CHANGED);
    try {
      return await withAuditContext({ via: "mcp" }, () => p.execute(stored.payload, ctx));
    } catch (error) {
      const message = failure(error);
      if (message) return refusal(`${message} Rien n'est fait : refaites l'aperçu.`);
      throw error;
    }
  }

  return [
    { name: `${p.action}_preview`, action: p.action, kind: "preview", description: p.description, input: p.input, available: available(p.right), run: preview as McpActionDef["run"] },
    { name: `${p.action}_confirm`, action: p.action, kind: "confirm", description: p.confirmDescription, input: confirmInput, available: available(p.right), run: confirm as McpActionDef["run"] },
  ];
}

const ASK_FIRST = "N'enregistre rien. Montrez le résumé et attendez l'accord explicite de la personne avant";

// ─── Créer des événements médias ─────────────────────────────────────────────

const id = z.string().trim().min(1).max(40);

export const createMediaEventsInput = z.object({
  events: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(255).describe("Nom de l'événement médias (ex. « Culte de célébration »)"),
        date: day.describe("AAAA-MM-JJ"),
        description: z.string().trim().max(2000).optional().describe("Description (facultative)"),
        planningEventId: id.optional().describe("Événement du calendrier à lier (identifiant proposé par l'aperçu) ; sans lui, aucun lien"),
      })
    )
    .min(1)
    .max(MAX_MEDIA_EVENTS)
    .describe(`Événements à créer, ${MAX_MEDIA_EVENTS} au plus par confirmation (au-delà, découper)`),
});

type NewMediaEvent = { name: string; date: string; description: string | null; planningEventId: string | null };
type CreatePayload = { create: NewMediaEvent[] };

async function sameDayPlanningEvents(churchId: string, dayKey: string) {
  return prisma.event.findMany({
    where: { churchId, isRecurrenceParent: false, date: parisDayRange(dayKey) },
    select: { id: true, title: true, date: true },
    orderBy: { date: "asc" },
  });
}

/** Événements du calendrier cités : ceux qui existent encore dans l'église. */
async function citedPlanningEvents(churchId: string, ids: string[]) {
  if (ids.length === 0) return [];
  return prisma.event.findMany({ where: { id: { in: ids }, churchId }, select: { id: true, date: true }, orderBy: { id: "asc" } });
}

async function prepareCreate(input: z.infer<typeof createMediaEventsInput>, ctx: ActionContext) {
  const keys = input.events.map((e) => `${e.name.trim().toLocaleLowerCase("fr")}|${e.date}`);
  if (new Set(keys).size !== keys.length) return "Le même événement (nom et date) apparaît deux fois dans la demande.";

  const cited = [...new Set(input.events.flatMap((e) => (e.planningEventId ? [e.planningEventId] : [])))];
  const found = await citedPlanningEvents(ctx.churchId, cited);
  if (found.length !== cited.length) return "Un événement du calendrier cité est inconnu dans cette église : aucun lien n'est posé, refaites l'aperçu sans lui ou avec un identifiant proposé.";

  const duplicates = await findDuplicateMediaEvents(ctx.churchId, input.events);
  const create: NewMediaEvent[] = [];
  const lines: string[] = [];
  for (const [i, e] of input.events.entries()) {
    const label = `« ${untrustedName(e.name)} » du ${formatDay(new Date(`${e.date}T12:00:00Z`))}`;
    const dup = duplicates[i];
    if (dup) {
      lines.push(`- ${label} : existe déjà (mediaEventId ${dup.id}), non recréé.`);
      continue;
    }
    create.push({ name: e.name, date: e.date, description: e.description ?? null, planningEventId: e.planningEventId ?? null });
    if (e.planningEventId) {
      lines.push(`- ${label} : sera créé, lié à l'événement du calendrier ${e.planningEventId}.`);
      continue;
    }
    const sameDay = await sameDayPlanningEvents(ctx.churchId, mediaEventDayKey(e.date));
    if (sameDay.length === 0) {
      lines.push(`- ${label} : sera créé, sans événement du calendrier ce jour-là.`);
    } else {
      lines.push(
        `- ${label} : sera créé sans lien. Événement(s) du calendrier ce jour-là, à proposer (refaire l'aperçu avec planningEventId pour lier) :`,
        ...sameDay.map((p) => `    · ${untrustedName(p.title)} à ${formatTime(p.date)} [planningEventId ${p.id}]`)
      );
    }
  }
  if (create.length === 0) return `Rien à créer : tous ces événements médias existent déjà.\n${lines.join("\n")}`;
  return { lines: [`${create.length} événement(s) médias à créer :`, ...lines], payload: { create } };
}

async function createState(payload: CreatePayload, ctx: ActionContext) {
  const duplicates = await findDuplicateMediaEvents(ctx.churchId, payload.create);
  const cited = [...new Set(payload.create.flatMap((e) => (e.planningEventId ? [e.planningEventId] : [])))];
  return { duplicates: duplicates.map((d) => d?.id ?? null), cited: (await citedPlanningEvents(ctx.churchId, cited)).map((p) => p.id) };
}

async function executeCreate(payload: CreatePayload, ctx: ActionContext): Promise<ActionResult> {
  const created: { id: string; name: string }[] = [];
  for (const e of payload.create) {
    const event = await createMediaEvent({ churchId: ctx.churchId, ...e, createdById: ctx.session.user.id! });
    created.push({ id: event.id, name: event.name });
  }
  const link = `${publicOrigin()}${paths.media.events()}`;
  return {
    text: `${created.length} événement(s) médias créé(s) :\n${created.map((c) => `- ${untrustedName(c.name)} [mediaEventId ${c.id}]`).join("\n")}\nVoir dans Koinonia : ${link}`,
    structured: { done: true, action: "create_media_events", mediaEventIds: created.map((c) => c.id), link },
  };
}

// ─── Ouvrir un ticket d'import ───────────────────────────────────────────────

export const importTicketInput = z.object({
  mediaEventId: id.describe("Événement médias visé (identifiant de media_events)"),
  maxFiles: z.number().int().min(1).max(IMPORT_TICKET_MAX_FILES).optional().describe(`Nombre maximum de photos, ${IMPORT_TICKET_MAX_FILES} par défaut et au plus`),
});

type TicketPayload = { mediaEventId: string; maxFiles: number };

const findEvent = (churchId: string, mediaEventId: string) =>
  prisma.mediaEvent.findFirst({ where: { id: mediaEventId, churchId }, select: { id: true, name: true, date: true } });

const TTL_HOURS = IMPORT_TICKET_TTL_MS / 3_600_000;

async function prepareTicket(input: z.infer<typeof importTicketInput>, ctx: ActionContext) {
  const event = await findEvent(ctx.churchId, input.mediaEventId);
  if (!event) return EVENT_NOT_FOUND;
  const maxFiles = input.maxFiles ?? IMPORT_TICKET_MAX_FILES;
  return {
    lines: [
      `Ticket d'import pour l'événement médias « ${untrustedName(event.name)} » du ${formatDay(event.date)}.`,
      `Jusqu'à ${maxFiles} photos (JPEG, PNG ou WebP, 50 Mo au plus chacune), valable ${TTL_HOURS} h à partir de la confirmation.`,
      "Les photos importées seront directement validées, à votre nom.",
      "Le ticket ne sera montré qu'une seule fois, à la confirmation, avec la commande à lancer sur votre PC Windows.",
    ],
    payload: { mediaEventId: event.id, maxFiles },
  };
}

function ticketCommand(token: string, origin: string): string {
  return [
    `$env:KOINONIA_TICKET = '${token}'`,
    `powershell -NoProfile -ExecutionPolicy Bypass -File .\\koinonia-import-photos.ps1 -Source 'D:\\…\\3_TRAITEES' -Koinonia '${origin}'`,
    "# puis, après la simulation : relancer la même commande en ajoutant -Appliquer",
  ].join("\n");
}

async function executeTicket(payload: TicketPayload, ctx: ActionContext): Promise<ActionResult> {
  const event = await findEvent(ctx.churchId, payload.mediaEventId);
  if (!event) throw new ApiError(404, EVENT_NOT_FOUND);
  const { token, ticket } = await createImportTicket({
    churchId: ctx.churchId,
    mediaEventId: event.id,
    createdById: ctx.session.user.id!,
    mcpGrantId: ctx.grantId,
    maxFiles: payload.maxFiles,
  });
  await logAudit({
    userId: ctx.session.user.id!,
    churchId: ctx.churchId,
    action: "CREATE",
    entityType: "MediaImportTicket",
    entityId: ticket.id,
    details: { mediaEventId: event.id, maxFiles: ticket.maxFiles, expiresAt: ticket.expiresAt.toISOString() },
  });
  const origin = publicOrigin();
  const scriptUrl = `${origin}${IMPORT_PHOTOS_SCRIPT_PATH}`;
  const command = ticketCommand(token, origin);
  const until = `${formatDay(ticket.expiresAt)} ${formatTime(ticket.expiresAt)}`;
  return {
    text: [
      `Ticket d'import ouvert pour « ${untrustedName(event.name)} » (jusqu'à ${ticket.maxFiles} photos, valable jusqu'au ${until}, identifiant ${ticket.id}).`,
      "Ce ticket ne sera plus jamais réaffiché : transmettez-le tel quel à la personne, sans le recopier ailleurs.",
      `Ticket : ${token}`,
      `1. Télécharger le script : ${scriptUrl}`,
      "2. Dans PowerShell, depuis le dossier du script, compléter -Source avec le dossier des photos retouchées, puis lancer (simulation, rien n'est envoyé) :",
      command,
      "Le ticket peut aussi être saisi à la demande du script (saisie masquée) au lieu de la variable d'environnement.",
    ].join("\n"),
    structured: {
      done: true,
      action: "media_import_ticket",
      ticketId: ticket.id,
      ticket: token,
      expiresAt: ticket.expiresAt.toISOString(),
      maxFiles: ticket.maxFiles,
      scriptUrl,
      command,
    },
  };
}

// ─── Révoquer un ticket ──────────────────────────────────────────────────────

export const revokeTicketInput = z.object({
  ticketId: id.describe("Ticket d'import (identifiant de media_import_status)"),
});

type RevokePayload = { ticketId: string };

async function revocableTicket(ticketId: string, ctx: ActionContext) {
  const ticket = await getImportTicket(ticketId);
  if (!ticket || ticket.churchId !== ctx.churchId) return null;
  const mayRevoke =
    ticket.createdById === ctx.session.user.id || (await hasChurchPermission(ctx.session, "media:manage", ctx.churchId));
  return mayRevoke ? ticket : null;
}

async function prepareRevoke(input: z.infer<typeof revokeTicketInput>, ctx: ActionContext) {
  const ticket = await revocableTicket(input.ticketId, ctx);
  if (!ticket) return "Ticket introuvable, ou vous n'êtes ni son auteur ni administrateur de l'église.";
  if (ticket.revokedAt) return "Ce ticket est déjà révoqué.";
  return {
    lines: [
      `Révocation du ticket ${ticket.id} (événement « ${untrustedName(ticket.mediaEvent.name)} », ouvert le ${formatDay(ticket.createdAt)} ${formatTime(ticket.createdAt)}).`,
      "Les envois suivants seront refusés ; les photos déjà importées restent.",
    ],
    payload: { ticketId: ticket.id },
  };
}

async function revokeState(payload: RevokePayload, ctx: ActionContext) {
  const ticket = await revocableTicket(payload.ticketId, ctx);
  return { found: Boolean(ticket), revokedAt: ticket?.revokedAt ?? null };
}

async function executeRevoke(payload: RevokePayload, ctx: ActionContext): Promise<ActionResult> {
  await revokeImportTicket(payload.ticketId, ctx.session.user.id!);
  return { text: "Ticket révoqué : les envois suivants seront refusés.", structured: { done: true, action: "revoke_media_import_ticket", ticketId: payload.ticketId } };
}

// ─── État des imports ────────────────────────────────────────────────────────

export const importStatusInput = z.object({
  ticketId: id.optional().describe("Ticket d'import visé"),
  mediaEventId: id.optional().describe("Événement médias visé ; sans l'un ni l'autre, les tickets récents de l'église"),
});

export async function mediaImportStatus(input: z.infer<typeof importStatusInput>, ctx: ActionContext): Promise<ActionResult> {
  if (!(await rights(ctx)).view) return refusal(NOT_ALLOWED);
  const tickets = await importStatus({ churchId: ctx.churchId, ticketId: input.ticketId, mediaEventId: input.mediaEventId });
  if (tickets.length === 0) return { text: "Aucun ticket d'import.", structured: { tickets: [] } };
  const lines = tickets.flatMap((t) => [
    `- Ticket ${t.id} · « ${untrustedName(t.mediaEvent.name)} » · ${STATE_LABEL[t.state]} · par ${untrustedName(t.author.name)} · ouvert le ${formatDay(t.createdAt)} ${formatTime(t.createdAt)}, expire le ${formatDay(t.expiresAt)} ${formatTime(t.expiresAt)}`,
    `  ${t.processed} traitée(s), ${t.received} en cours de réception, ${t.duplicates} déjà présente(s), ${t.rejected} refusée(s) · plafond ${t.maxFiles}`,
    ...t.rejections.map((r) => `  refus : ${untrustedText(r.filename, 120)} — ${untrustedText(r.reason ?? "", 200)}`),
  ]);
  return {
    text: `Imports de photos :\n${lines.join("\n")}`,
    structured: {
      tickets: tickets.map((t) => ({
        ticketId: t.id,
        mediaEventId: t.mediaEvent.id,
        state: t.state,
        author: t.author.name,
        createdAt: t.createdAt.toISOString(),
        expiresAt: t.expiresAt.toISOString(),
        maxFiles: t.maxFiles,
        received: t.received,
        processed: t.processed,
        duplicates: t.duplicates,
        rejected: t.rejected,
        rejections: t.rejections.map((r) => ({ filename: untrustedText(r.filename, 120), reason: untrustedText(r.reason ?? "", 200) })),
      })),
    },
  };
}

// ─── Catalogue ───────────────────────────────────────────────────────────────

export const MEDIA_ACTIONS: McpActionDef[] = [
  ...pair({
    action: "create_media_events",
    right: "upload",
    description: `Prépare la création de 1 à ${MAX_MEDIA_EVENTS} événements médias photos (nom, date, description, lien facultatif vers un événement du calendrier). Les doublons (même nom, même jour) sont signalés et non recréés ; pour chaque événement sans lien, les événements du calendrier du même jour sont proposés (planningEventId), le lien n'est posé que si l'aperçu est refait avec lui. ${ASK_FIRST} create_media_events_confirm.`,
    confirmDescription: "Crée les événements médias préparés par create_media_events_preview, avec son jeton.",
    input: createMediaEventsInput,
    prepare: prepareCreate,
    state: createState,
    execute: executeCreate,
  }),
  ...pair({
    action: "media_import_ticket",
    right: "import",
    refused: NOT_IMPORTER,
    description: `Prépare l'ouverture d'un ticket d'import de photos pour un événement médias : le script fourni par Koinonia, lancé par la personne sur son PC Windows, enverra les photos retouchées (jamais par la conversation). Ticket valable ${TTL_HOURS} h, ${IMPORT_TICKET_MAX_FILES} photos au plus, photos validées au nom de la personne. Exige le droit d'envoyer et de valider des photos. ${ASK_FIRST} media_import_ticket_confirm.`,
    confirmDescription:
      "Ouvre le ticket préparé par media_import_ticket_preview et rend, une seule fois, le ticket, l'adresse du script et la commande à lancer. Transmettez-les tels quels à la personne ; ils ne seront plus jamais réaffichés.",
    input: importTicketInput,
    prepare: prepareTicket,
    state: async (payload: TicketPayload, ctx) => ({ event: (await findEvent(ctx.churchId, payload.mediaEventId))?.id ?? null }),
    execute: executeTicket,
  }),
  ...pair({
    action: "revoke_media_import_ticket",
    right: "upload",
    description: `Prépare la révocation d'un ticket d'import de photos (son auteur, ou l'administration de l'église). ${ASK_FIRST} revoke_media_import_ticket_confirm.`,
    confirmDescription: "Révoque le ticket préparé par revoke_media_import_ticket_preview, avec son jeton. Effet immédiat ; les photos déjà importées restent.",
    input: revokeTicketInput,
    prepare: prepareRevoke,
    state: revokeState,
    execute: executeRevoke,
  }),
  {
    name: "media_import_status",
    action: "media_import_status",
    kind: "read",
    description:
      "État des imports de photos par ticket ou par événement médias : photos reçues, traitées, déjà présentes et refusées (avec motif), état du ticket (actif, expiré, épuisé, révoqué). Ne montre jamais le ticket lui-même.",
    input: importStatusInput,
    available: available("view"),
    run: mediaImportStatus as McpActionDef["run"],
  },
];
