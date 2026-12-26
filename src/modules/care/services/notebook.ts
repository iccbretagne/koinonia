import { randomUUID } from "node:crypto";
import type { Session } from "next-auth";
import JSZip from "jszip";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api-utils";
import { logAudit } from "@/lib/audit";
import { createNotification } from "@/lib/notifications";
import { DEPT_FN } from "@/lib/department-functions";
import { getFunctionDepartmentIds } from "@/lib/function-departments";
import { paths } from "@/lib/paths";
import type { PastoralNoteKind } from "@/generated/prisma/client";
import { isNotebookCryptoAvailable, openOrNull, seal, type SealContext } from "./notebook-crypto";
import { renderNotebookPdf, type NotebookPdfPerson } from "./notebook-pdf";
import type { NotebookContactInput, NotebookExportInput, NotebookNoteInput } from "../schemas";

/**
 * Carnet d'entretiens pastoraux (spec 105, ADR-0039).
 *
 * Règle unique : une personne du carnet et ses notes appartiennent à leur **auteur**. Aucune
 * permission de rôle ne les ouvre, Super Admin compris — chaque fonction filtre sur
 * `authorId = session.user.id` et répond 404 sinon (même réponse qu'une absence). Le contenu est
 * chiffré (`notebook-crypto.ts`) ; rien de ce contenu ne part dans le journal d'audit ni dans
 * une notification.
 */

const NOT_FOUND = "Introuvable";

export interface NotebookAccess {
  /** Clé de chiffrement configurée sur l'instance. */
  available: boolean;
  /** Profil pastoral rattaché au compte, ou accompagnant possible (MSDP) : peut ajouter. */
  canCreate: boolean;
  /** A déjà un carnet dans cette église (garde l'accès à ses notes après sa fonction). */
  hasEntries: boolean;
}

export function isNotebookAllowed(access: NotebookAccess): boolean {
  return access.canCreate || access.hasEntries;
}

/**
 * Accompagnant possible (spec 056) pour **un** compte, sans charger tout le vivier : même règle
 * que `listCompanionCandidates` + `isCompanionEligible` (fiche STAR liée et validée, puis
 * exception déclarée, puis appartenance ou responsabilité MSDP).
 */
async function isCompanionUser(churchId: string, userId: string): Promise<boolean> {
  const link = await prisma.memberUserLink.findFirst({
    where: { churchId, userId, validatedAt: { not: null } },
    select: { member: { select: { departments: { select: { departmentId: true } } } } },
  });
  if (!link) return false;
  const exception = await prisma.careCompanion.findFirst({ where: { churchId, userId }, select: { mode: true } });
  if (exception) return exception.mode === "ADDED";
  const msdpDeptIds = await getFunctionDepartmentIds(churchId, DEPT_FN.MSDP);
  if (msdpDeptIds.length === 0) return false;
  if (link.member.departments.some((d) => msdpDeptIds.includes(d.departmentId))) return true;
  const head = await prisma.userChurchRole.findFirst({
    where: { churchId, userId, departments: { some: { departmentId: { in: msdpDeptIds } } } },
    select: { id: true },
  });
  return !!head;
}

async function canKeepNotebook(churchId: string, userId: string): Promise<boolean> {
  const profile = await prisma.pastoralProfile.findFirst({ where: { churchId, userId }, select: { id: true } });
  if (profile) return true;
  return isCompanionUser(churchId, userId);
}

export async function getNotebookAccess(session: Session, churchId: string): Promise<NotebookAccess> {
  const userId = session.user.id!;
  const [canCreate, entries] = await Promise.all([
    canKeepNotebook(churchId, userId),
    prisma.pastoralNotebookContact.count({ where: { churchId, authorId: userId } }),
  ]);
  return { available: isNotebookCryptoAvailable(), canCreate, hasEntries: entries > 0 };
}

/** 404 sans carnet possible ; 503 si la clé manque. */
export async function requireNotebookAccess(
  session: Session,
  churchId: string,
  opts: { create?: boolean } = {}
): Promise<NotebookAccess> {
  const access = await getNotebookAccess(session, churchId);
  if (opts.create ? !access.canCreate : !isNotebookAllowed(access)) throw new ApiError(404, NOT_FOUND);
  if (!access.available) throw new ApiError(503, "Carnet d'entretiens indisponible sur cette instance");
  return access;
}

function assertAvailable() {
  if (!isNotebookCryptoAvailable()) throw new ApiError(503, "Carnet d'entretiens indisponible sur cette instance");
}

// ─── Lecture ──────────────────────────────────────────────────────────────────

const ctxContact = (c: { id: string; churchId: string; authorId: string }): SealContext => ({
  churchId: c.churchId,
  table: "contact",
  id: c.id,
  authorId: c.authorId,
  field: "name",
});
const ctxNote = (
  n: { id: string; churchId: string; authorId: string },
  field: "body" | "prayer"
): SealContext => ({ churchId: n.churchId, table: "note", id: n.id, authorId: n.authorId, field });

const ILLEGIBLE = "(contenu illisible)";

export interface NotebookContactSummary {
  id: string;
  name: string;
  noteCount: number;
  lastHeldOn: string | null;
  source: "APPOINTMENT" | "FOLLOWUP" | null;
}

export async function listNotebookContacts(session: Session, churchId: string): Promise<NotebookContactSummary[]> {
  assertAvailable();
  const authorId = session.user.id!;
  const rows = await prisma.pastoralNotebookContact.findMany({
    where: { churchId, authorId },
    select: {
      id: true,
      churchId: true,
      authorId: true,
      nameEnc: true,
      appointmentRequestId: true,
      msdpFollowUpId: true,
      notes: { select: { heldOn: true }, orderBy: { heldOn: "desc" } },
    },
  });
  return rows
    .map((c) => ({
      id: c.id,
      name: openOrNull(c.nameEnc, ctxContact(c)) ?? ILLEGIBLE,
      noteCount: c.notes.length,
      lastHeldOn: c.notes[0]?.heldOn.toISOString().slice(0, 10) ?? null,
      source: c.appointmentRequestId ? ("APPOINTMENT" as const) : c.msdpFollowUpId ? ("FOLLOWUP" as const) : null,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

export interface NotebookNote {
  id: string;
  heldOn: string;
  kind: PastoralNoteKind;
  body: string;
  prayer: string | null;
  transmittedBy: string | null;
  transmittedAt: string | null;
  updatedAt: string;
}

export interface NotebookContactDetail {
  id: string;
  churchId: string;
  name: string;
  notes: NotebookNote[];
}

const noteSelect = {
  id: true,
  churchId: true,
  authorId: true,
  heldOn: true,
  kind: true,
  bodyEnc: true,
  prayerEnc: true,
  transmittedAt: true,
  updatedAt: true,
  transmittedBy: { select: { name: true, displayName: true } },
} as const;

type NoteRow = {
  id: string;
  churchId: string;
  authorId: string;
  heldOn: Date;
  kind: PastoralNoteKind;
  bodyEnc: string;
  prayerEnc: string | null;
  transmittedAt: Date | null;
  updatedAt: Date;
  transmittedBy: { name: string | null; displayName: string | null } | null;
};

function toNote(n: NoteRow): NotebookNote {
  return {
    id: n.id,
    heldOn: n.heldOn.toISOString().slice(0, 10),
    kind: n.kind,
    body: openOrNull(n.bodyEnc, ctxNote(n, "body")) ?? ILLEGIBLE,
    prayer: n.prayerEnc ? openOrNull(n.prayerEnc, ctxNote(n, "prayer")) ?? ILLEGIBLE : null,
    transmittedBy: n.transmittedAt ? n.transmittedBy?.displayName ?? n.transmittedBy?.name ?? "un accompagnant" : null,
    transmittedAt: n.transmittedAt?.toISOString() ?? null,
    updatedAt: n.updatedAt.toISOString(),
  };
}

/** Fiche d'une personne du carnet — 404 si elle n'est pas à la session, quel que soit son rôle. */
export async function getNotebookContact(session: Session, contactId: string): Promise<NotebookContactDetail> {
  assertAvailable();
  const c = await prisma.pastoralNotebookContact.findFirst({
    where: { id: contactId, authorId: session.user.id! },
    select: {
      id: true,
      churchId: true,
      authorId: true,
      nameEnc: true,
      notes: { select: noteSelect, orderBy: [{ heldOn: "desc" }, { createdAt: "desc" }] },
    },
  });
  if (!c) throw new ApiError(404, NOT_FOUND);
  return {
    id: c.id,
    churchId: c.churchId,
    name: openOrNull(c.nameEnc, ctxContact(c)) ?? ILLEGIBLE,
    notes: c.notes.map(toNote),
  };
}

async function ownContact(session: Session, contactId: string) {
  const c = await prisma.pastoralNotebookContact.findFirst({
    where: { id: contactId, authorId: session.user.id! },
    select: { id: true, churchId: true, authorId: true, nameEnc: true, appointmentRequestId: true, msdpFollowUpId: true },
  });
  if (!c) throw new ApiError(404, NOT_FOUND);
  return c;
}

async function ownNote(session: Session, noteId: string) {
  const n = await prisma.pastoralNote.findFirst({
    where: { id: noteId, authorId: session.user.id! },
    select: { id: true, churchId: true, authorId: true, contactId: true },
  });
  if (!n) throw new ApiError(404, NOT_FOUND);
  return n;
}

// ─── Accompagnements confiés (pré-remplissage) ───────────────────────────────

export interface NotebookSource {
  kind: "APPOINTMENT" | "FOLLOWUP";
  id: string;
  name: string;
  date: string;
}

/** Rendez-vous et suivis dont la session est l'accompagnant en charge. */
export async function listNotebookSources(session: Session, churchId: string): Promise<NotebookSource[]> {
  const userId = session.user.id!;
  const [appointments, followUps] = await Promise.all([
    prisma.appointmentRequest.findMany({
      where: {
        churchId,
        status: { in: ["VALIDATED", "SCHEDULED", "CLOSED"] },
        OR: [{ assignedTo: { userId } }, { assignedMemberId: userId }],
      },
      select: { id: true, firstName: true, lastName: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
    prisma.msdpFollowUp.findMany({
      where: { churchId, OR: [{ assignedProfile: { userId } }, { assignedConseillerMsdpId: userId }] },
      select: { id: true, firstName: true, lastName: true, createdAt: true },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  ]);
  return [
    ...appointments.map((a) => ({ kind: "APPOINTMENT" as const, id: a.id, name: `${a.firstName} ${a.lastName}`.trim(), date: a.createdAt.toISOString() })),
    ...followUps.map((f) => ({ kind: "FOLLOWUP" as const, id: f.id, name: `${f.firstName} ${f.lastName}`.trim(), date: f.createdAt.toISOString() })),
  ].sort((a, b) => b.date.localeCompare(a.date));
}

// ─── Écriture ─────────────────────────────────────────────────────────────────

export async function createNotebookContact(
  session: Session,
  input: NotebookContactInput
): Promise<{ id: string }> {
  const { churchId } = input;
  await requireNotebookAccess(session, churchId, { create: true });
  const authorId = session.user.id!;

  let name = input.name?.trim() ?? "";
  let appointmentRequestId: string | null = null;
  let msdpFollowUpId: string | null = null;
  if (input.source) {
    const src = (await listNotebookSources(session, churchId)).find(
      (s) => s.kind === input.source!.kind && s.id === input.source!.id
    );
    if (!src) throw new ApiError(400, "Cet accompagnement ne vous est pas confié");
    if (!name) name = src.name;
    if (src.kind === "APPOINTMENT") appointmentRequestId = src.id;
    else msdpFollowUpId = src.id;
  }
  if (!name) throw new ApiError(400, "Nom requis");

  const id = randomUUID();
  await prisma.pastoralNotebookContact.create({
    data: {
      id,
      churchId,
      authorId,
      nameEnc: seal(name, { churchId, table: "contact", id, authorId, field: "name" }),
      appointmentRequestId,
      msdpFollowUpId,
    },
  });
  await logAudit({ userId: authorId, churchId, action: "CREATE", entityType: "PastoralNotebookContact", entityId: id });
  return { id };
}

export async function renameNotebookContact(session: Session, contactId: string, name: string) {
  assertAvailable();
  const c = await ownContact(session, contactId);
  await prisma.pastoralNotebookContact.update({
    where: { id: c.id },
    data: { nameEnc: seal(name.trim(), ctxContact(c)) },
  });
  await logAudit({ userId: c.authorId, churchId: c.churchId, action: "UPDATE", entityType: "PastoralNotebookContact", entityId: c.id });
}

export async function deleteNotebookContact(session: Session, contactId: string) {
  const c = await ownContact(session, contactId);
  const noteCount = await prisma.pastoralNote.count({ where: { contactId: c.id } });
  await prisma.pastoralNotebookContact.delete({ where: { id: c.id } });
  await logAudit({
    userId: c.authorId,
    churchId: c.churchId,
    action: "DELETE",
    entityType: "PastoralNotebookContact",
    entityId: c.id,
    details: { noteCount },
  });
}

function heldOnDate(day: string): Date {
  return new Date(`${day}T00:00:00.000Z`);
}

export async function createNotebookNote(
  session: Session,
  contactId: string,
  input: NotebookNoteInput
): Promise<{ id: string }> {
  assertAvailable();
  const c = await ownContact(session, contactId);
  const id = randomUUID();
  const base = { id, churchId: c.churchId, authorId: c.authorId };
  await prisma.pastoralNote.create({
    data: {
      ...base,
      contactId: c.id,
      heldOn: heldOnDate(input.heldOn),
      kind: input.kind,
      bodyEnc: seal(input.body, ctxNote(base, "body")),
      prayerEnc: input.prayer ? seal(input.prayer, ctxNote(base, "prayer")) : null,
    },
  });
  await logAudit({ userId: c.authorId, churchId: c.churchId, action: "CREATE", entityType: "PastoralNote", entityId: id });
  return { id };
}

export async function updateNotebookNote(session: Session, noteId: string, input: NotebookNoteInput) {
  assertAvailable();
  const n = await ownNote(session, noteId);
  await prisma.pastoralNote.update({
    where: { id: n.id },
    data: {
      heldOn: heldOnDate(input.heldOn),
      kind: input.kind,
      bodyEnc: seal(input.body, ctxNote(n, "body")),
      prayerEnc: input.prayer ? seal(input.prayer, ctxNote(n, "prayer")) : null,
    },
  });
  await logAudit({ userId: n.authorId, churchId: n.churchId, action: "UPDATE", entityType: "PastoralNote", entityId: n.id });
}

export async function deleteNotebookNote(session: Session, noteId: string) {
  const n = await ownNote(session, noteId);
  await prisma.pastoralNote.delete({ where: { id: n.id } });
  await logAudit({ userId: n.authorId, churchId: n.churchId, action: "DELETE", entityType: "PastoralNote", entityId: n.id });
}

// ─── Transmission ─────────────────────────────────────────────────────────────

export interface NotebookRecipient {
  id: string;
  name: string;
}

/** Comptes qui peuvent tenir un carnet dans l'église (profil pastoral lié ou accompagnant), hors soi. */
export async function listNotebookRecipients(session: Session, churchId: string): Promise<NotebookRecipient[]> {
  const self = session.user.id!;
  const { listEligibleCompanions } = await import("./companions");
  const [profiles, companions] = await Promise.all([
    prisma.pastoralProfile.findMany({
      where: { churchId, userId: { not: null } },
      select: { userId: true, name: true },
    }),
    listEligibleCompanions(churchId),
  ]);
  const byId = new Map<string, string>();
  for (const p of profiles) if (p.userId) byId.set(p.userId, p.name);
  for (const c of companions) if (!byId.has(c.id)) byId.set(c.id, c.name ?? c.email ?? "Accompagnant");
  byId.delete(self);
  return [...byId.entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
}

/**
 * Transmet des notes d'**une** personne du carnet à un autre accompagnant : une **copie**
 * rechiffrée sous son AAD, rangée chez lui sous la même personne (même accompagnement
 * d'origine, sinon une nouvelle fiche au même nom). L'original reste à son auteur. Le
 * destinataire est prévenu sans nom ni contenu.
 */
export async function transmitNotebookNotes(
  session: Session,
  input: { noteIds: string[]; recipientUserId: string }
): Promise<{ count: number }> {
  assertAvailable();
  const authorId = session.user.id!;
  if (input.recipientUserId === authorId) throw new ApiError(400, "Choisissez un autre accompagnant");

  const notes = await prisma.pastoralNote.findMany({
    where: { id: { in: input.noteIds }, authorId },
    select: { ...noteSelect, contactId: true },
  });
  if (notes.length !== new Set(input.noteIds).size) throw new ApiError(404, NOT_FOUND);
  const contactIds = new Set(notes.map((n) => n.contactId));
  if (contactIds.size !== 1) throw new ApiError(400, "Transmettez les notes d'une seule personne à la fois");
  const contact = await ownContact(session, [...contactIds][0]);
  const churchId = contact.churchId;

  if (!(await canKeepNotebook(churchId, input.recipientUserId))) {
    throw new ApiError(400, "Cette personne n'est pas un accompagnant de l'église");
  }

  const plain = notes.map((n) => ({
    heldOn: n.heldOn,
    kind: n.kind,
    body: openOrNull(n.bodyEnc, ctxNote(n, "body")),
    prayer: n.prayerEnc ? openOrNull(n.prayerEnc, ctxNote(n, "prayer")) : null,
  }));
  if (plain.some((p) => p.body === null)) throw new ApiError(409, "Une note est illisible et ne peut être transmise");
  const name = openOrNull(contact.nameEnc, ctxContact(contact));
  if (name === null) throw new ApiError(409, "Cette fiche est illisible et ne peut être transmise");

  const recipientId = input.recipientUserId;
  const now = new Date();
  const recipientContactId = await prisma.$transaction(async (tx) => {
    const sourceLink = contact.appointmentRequestId
      ? { appointmentRequestId: contact.appointmentRequestId }
      : contact.msdpFollowUpId
        ? { msdpFollowUpId: contact.msdpFollowUpId }
        : null;
    const existing = sourceLink
      ? await tx.pastoralNotebookContact.findFirst({ where: { churchId, authorId: recipientId, ...sourceLink }, select: { id: true } })
      : null;
    let targetId = existing?.id;
    if (!targetId) {
      targetId = randomUUID();
      await tx.pastoralNotebookContact.create({
        data: {
          id: targetId,
          churchId,
          authorId: recipientId,
          nameEnc: seal(name, { churchId, table: "contact", id: targetId, authorId: recipientId, field: "name" }),
          appointmentRequestId: contact.appointmentRequestId,
          msdpFollowUpId: contact.msdpFollowUpId,
        },
      });
    }
    for (const p of plain) {
      const id = randomUUID();
      const base = { id, churchId, authorId: recipientId };
      await tx.pastoralNote.create({
        data: {
          ...base,
          contactId: targetId,
          heldOn: p.heldOn,
          kind: p.kind,
          bodyEnc: seal(p.body!, ctxNote(base, "body")),
          prayerEnc: p.prayer ? seal(p.prayer, ctxNote(base, "prayer")) : null,
          transmittedById: authorId,
          transmittedAt: now,
        },
      });
    }
    return targetId;
  });

  await logAudit({
    userId: authorId,
    churchId,
    action: "UPDATE",
    entityType: "PastoralNoteTransmission",
    entityId: contact.id,
    details: { recipientUserId: recipientId, count: plain.length },
  });
  const from = session.user.name ?? "Un accompagnant";
  await createNotification({
    userId: recipientId,
    domain: "care",
    type: "PASTORAL_NOTES_TRANSMITTED",
    title: "Notes d'entretien transmises",
    message: `${from} vous a transmis ${plain.length > 1 ? `${plain.length} notes` : "une note"} d'entretien.`,
    link: paths.care.notebookContact(recipientContactId),
  });
  return { count: plain.length };
}

// ─── Export ───────────────────────────────────────────────────────────────────

export interface NotebookExportFile {
  filename: string;
  contentType: string;
  body: Buffer;
}

function slug(s: string): string {
  return (
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "personne"
  );
}

/**
 * Export PDF de ses propres notes : une personne, ou plusieurs (un PDF unique ou une archive d'un
 * PDF par personne), limité à une période si demandé. Une personne d'autrui ⇒ 404.
 */
export async function exportNotebook(session: Session, input: NotebookExportInput): Promise<NotebookExportFile> {
  assertAvailable();
  const authorId = session.user.id!;
  const ids = [...new Set(input.contactIds)];
  const contacts = await prisma.pastoralNotebookContact.findMany({
    where: { id: { in: ids }, authorId, churchId: input.churchId },
    select: {
      id: true,
      churchId: true,
      authorId: true,
      nameEnc: true,
      notes: {
        where: {
          heldOn: {
            ...(input.from ? { gte: heldOnDate(input.from) } : {}),
            ...(input.to ? { lte: heldOnDate(input.to) } : {}),
          },
        },
        select: noteSelect,
        orderBy: [{ heldOn: "asc" }, { createdAt: "asc" }],
      },
    },
  });
  if (contacts.length !== ids.length) throw new ApiError(404, NOT_FOUND);

  const church = await prisma.church.findUnique({ where: { id: input.churchId }, select: { name: true } });
  const people: NotebookPdfPerson[] = contacts
    .map((c) => ({ name: openOrNull(c.nameEnc, ctxContact(c)) ?? ILLEGIBLE, notes: c.notes.map(toNote) }))
    .sort((a, b) => a.name.localeCompare(b.name, "fr", { sensitivity: "base" }));
  const meta = {
    churchName: church?.name ?? "",
    author: session.user.name ?? "",
    period: { from: input.from ?? null, to: input.to ?? null },
    generatedAt: new Date(),
  };
  const stamp = new Date().toISOString().slice(0, 10);

  await logAudit({
    userId: authorId,
    churchId: input.churchId,
    action: "EXPORT",
    entityType: "PastoralNotebook",
    entityId: authorId,
    details: { contacts: people.length, notes: people.reduce((s, p) => s + p.notes.length, 0), format: input.format },
  });

  if (input.format === "zip" && people.length > 1) {
    const zip = new JSZip();
    const used = new Set<string>();
    for (const p of people) {
      let base = `entretiens-${slug(p.name)}`;
      for (let i = 2; used.has(base); i++) base = `entretiens-${slug(p.name)}-${i}`;
      used.add(base);
      zip.file(`${base}.pdf`, await renderNotebookPdf([p], meta));
    }
    return {
      filename: `entretiens-${stamp}.zip`,
      contentType: "application/zip",
      body: await zip.generateAsync({ type: "nodebuffer" }),
    };
  }
  return {
    filename: people.length === 1 ? `entretiens-${slug(people[0].name)}-${stamp}.pdf` : `entretiens-${stamp}.pdf`,
    contentType: "application/pdf",
    body: await renderNotebookPdf(people, meta),
  };
}
