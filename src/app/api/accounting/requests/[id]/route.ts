import { requireAuth, hasPastoralRead } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { buildAccountingStatusEmail } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { cancelPieceRequest, claimJustification, editRequest, notifyAccountingNewRequest, getAccountingDepartmentScope, requestPiece, setRequestArchived, recordDepositReturn, cancelDepositReturn } from "@/modules/accounting";
import type { z } from "zod";
import { accountingAccessFor } from "../../_access";
import { patchSchema } from "./contract";
import { paths } from "@/lib/paths";

/** Demande vue en lecture pastorale ou en consultation déléguée (spec 107) : sans email du demandeur, pièces réduites à leur nom. */
function readOnlyProjection<
  T extends { submittedBy: { email: string | null } | null; attachments: { id: string; filename: string; mimeType: string; size: number }[] },
>(req: T) {
  return {
    ...req,
    submittedBy: req.submittedBy ? { ...req.submittedBy, email: null } : null,
    attachments: req.attachments.map(({ id, filename, mimeType, size }) => ({ id, filename, mimeType, size })),
    readOnly: true as const,
  };
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const req = await prisma.financialRequest.findUnique({
      where: { id },
      include: {
        department:   { select: { id: true, name: true, ministry: { select: { name: true } } } },
        submittedBy:  { select: { id: true, name: true, email: true } },
        processedBy:  { select: { id: true, name: true } },
        payments:     { orderBy: { scheduledDate: "asc" }, include: { releasedBy: { select: { id: true, name: true } } } },
        attachments:  true,
        series:       { select: { id: true, label: true, recurrenceEvery: true, recurrenceUnit: true, status: true } },
        correctionOf: { select: { id: true, label: true, status: true } },
        corrections:  { select: { id: true, label: true, status: true, createdAt: true } },
      },
    });

    const { churchId, permissions, delegatedReader } = await accountingAccessFor(session, req?.churchId);
    const canView = permissions.has("accounting:view");
    // Lecture pastorale (spec 092, exception 3) : toute l'église, en lecture seule.
    const pastoralRead = hasPastoralRead(session, churchId);
    if (!canView && !pastoralRead) throw new ApiError(403, "Accès refusé");
    if (req?.churchId !== churchId) throw new ApiError(404, "Demande introuvable");

    // Scope : managers voient tout ; sinon vérifier que la demande est dans le périmètre
    if (!permissions.has("accounting:manage")) {
      // Propre demande → toujours accessible
      if (req.submittedById !== session.user.id!) {
        const allowedDeptIds = canView ? ((await getAccountingDepartmentScope(session, churchId)) ?? []) : [];
        if (!req.departmentId || !allowedDeptIds.includes(req.departmentId)) {
          if (!pastoralRead && !delegatedReader) throw new ApiError(403, "Accès refusé");
          // Hors périmètre de rôle, lu au seul titre pastoral ou délégué : ni email du demandeur ni clé de
          // stockage des pièces (leur téléchargement reste refusé par `canReadAttachment`).
          return successResponse(readOnlyProjection(req));
        }
      }
    }

    return successResponse(req);
  } catch (error) {
    return errorResponse(error);
  }
}

type PatchBody = z.infer<typeof patchSchema>;
type ExistingRequest = NonNullable<Awaited<ReturnType<typeof prisma.financialRequest.findUnique>>>;
type ActionContext = { id: string; existing: ExistingRequest; userId: string; userName: string; churchId: string };

/** Décision de la compta au journal de l'église, avec l'église d'origine si elle est déléguée. */
function auditDecision({ id, userId, churchId }: Pick<ActionContext, "id" | "userId" | "churchId">, details: Record<string, unknown>) {
  return logAudit({ userId, churchId, action: "UPDATE", entityType: "FinancialRequest", entityId: id, details });
}

/**
 * Change l'état d'une demande seulement si elle est encore dans l'un des états attendus : deux
 * décisions simultanées (double clic, deux comptables) n'en laissent passer qu'une.
 */
async function moveRequest(
  client: Pick<typeof prisma, "financialRequest">,
  id: string,
  from: ExistingRequest["status"][],
  data: Parameters<typeof prisma.financialRequest.updateMany>[0]["data"]
) {
  const moved = await client.financialRequest.updateMany({ where: { id, status: { in: from } }, data });
  if (moved.count !== 1) throw new ApiError(409, "Cette demande vient d'être traitée par quelqu'un d'autre. Rechargez la page.");
  return client.financialRequest.findUniqueOrThrow({ where: { id } });
}

/** Seul le demandeur peut annuler, seulement si SUBMITTED. */
async function cancelRequest({ id, existing, userId, churchId }: ActionContext) {
  if (existing.submittedById !== userId) throw new ApiError(403, "Accès refusé");
  if (existing.status !== "SUBMITTED") throw new ApiError(400, "Seule une demande en attente peut être annulée");

  const updated = await moveRequest(prisma, id, ["SUBMITTED"], { status: "CANCELLED" });
  await notifySubmitter(existing, "CANCELLED", churchId);
  return updated;
}

/** Le demandeur modifie sa demande en attente (spec 098) ; la compta est prévenue à chaque fois. */
async function editOwnRequest({ id, userId, churchId }: ActionContext, body: Extract<PatchBody, { action: "edit" }>) {
  const { type, label, description, amount, departmentId, shuttleNature, shuttleVendor, shuttleLiters, shuttleKm } = body;
  const shuttle = shuttleNature === undefined ? undefined : { shuttleNature, shuttleVendor, shuttleLiters, shuttleKm };
  const updated = await editRequest(id, { userId, churchId }, { type, label, description, amount, departmentId, shuttle });
  notifyAccountingNewRequest(churchId, updated, { edited: true }).catch(() => {});
  return updated;
}

async function processRequest(
  { id, existing, userId, churchId }: ActionContext,
  body: Extract<PatchBody, { action: "process" }>
) {
  if (existing.status !== "SUBMITTED") throw new ApiError(400, "La demande n'est pas en attente");
  const updated = await moveRequest(prisma, id, ["SUBMITTED"], {
    status:       "PROCESSING",
    priority:     body.priority,
    priorityNote: body.priorityNote,
    processedById: userId,
    processedAt:  new Date(),
  });
  await auditDecision({ id, userId, churchId }, { action: "process", priority: body.priority });
  await notifySubmitter(existing, "PROCESSING", churchId, body.priority, body.priorityNote);
  return updated;
}

async function approveRequest(
  { id, existing, userId, churchId }: ActionContext,
  body: Extract<PatchBody, { action: "approve" }>
) {
  if (existing.status !== "PROCESSING") throw new ApiError(400, "La demande n'est pas en cours de traitement");

  const updated = await prisma.$transaction(async (tx) => {
    const req = await moveRequest(tx, id, ["PROCESSING"], { status: "APPROVED" });
    await tx.financialPayment.createMany({
      data: body.payments.map((p) => ({
        requestId:     id,
        amount:        p.amount,
        scheduledDate: new Date(p.scheduledDate),
        note:          p.note,
      })),
    });
    // Si demande récurrente : créer l'occurrence suivante
    if (existing.seriesId) {
      await createNextOccurrence(tx, existing);
    }
    return req;
  });

  await auditDecision({ id, userId, churchId }, { action: "approve", payments: body.payments.map((p) => p.amount) });
  await notifySubmitter(existing, "APPROVED", churchId);
  return updated;
}

async function rejectRequest(
  { id, existing, userId, churchId }: ActionContext,
  body: Extract<PatchBody, { action: "reject" }>
) {
  if (!["SUBMITTED", "PROCESSING"].includes(existing.status)) {
    throw new ApiError(400, "Cette demande ne peut plus être rejetée");
  }
  const updated = await moveRequest(prisma, id, ["SUBMITTED", "PROCESSING"], {
    status:          "REJECTED",
    rejectionReason: body.rejectionReason,
    processedById:   userId,
    processedAt:     new Date(),
  });
  await auditDecision({ id, userId, churchId }, { action: "reject", reason: body.rejectionReason });
  await notifySubmitter(existing, "REJECTED", churchId, undefined, undefined, body.rejectionReason);
  return updated;
}

/** Actions de la comptabilité, toutes soumises à accounting:manage. */
function manageAction(context: ActionContext, body: Exclude<PatchBody, { action: "cancel" | "edit" }>) {
  switch (body.action) {
    case "process":
      return processRequest(context, body);
    case "approve":
      return approveRequest(context, body);
    case "reject":
      return rejectRequest(context, body);
    case "claimJustification":
      // Arriéré (spec 078) : la compta voit toute l'église.
      return claimJustification(context.id, { userId: context.userId, churchId: context.churchId, manage: true, scope: null });
    case "requestPiece":
      return requestPiece(context.id, { id: context.userId, name: context.userName }, body.note);
    case "cancelPieceRequest":
      return cancelPieceRequest(context.id, { id: context.userId, name: context.userName });
    case "archive":
    case "unarchive":
      return setRequestArchived(context.id, body.action === "archive", { id: context.userId, churchId: context.churchId });
    case "recordDepositReturn":
      return recordDepositReturn(context.id, body, { id: context.userId, churchId: context.churchId });
    case "cancelDepositReturn":
      return cancelDepositReturn(context.id, { id: context.userId, churchId: context.churchId });
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const existing = await prisma.financialRequest.findUnique({ where: { id } });
    const { churchId, permissions } = await accountingAccessFor(session, existing?.churchId);
    if (existing?.churchId !== churchId) throw new ApiError(404, "Demande introuvable");

    const body = patchSchema.parse(await request.json());
    const context: ActionContext = { id, existing, userId: session.user.id!, userName: session.user.name ?? session.user.email ?? "La comptabilité", churchId };

    if (body.action === "cancel") return successResponse(await cancelRequest(context));
    if (body.action === "edit") return successResponse(await editOwnRequest(context, body));

    // Les autres actions requièrent accounting:manage
    if (!permissions.has("accounting:manage")) throw new ApiError(403, "Accès refusé");
    return successResponse(await manageAction(context, body));
  } catch (error) {
    return errorResponse(error);
  }
}

async function createNextOccurrence(
  tx: Parameters<Parameters<typeof prisma.$transaction>[0]>[0],
  current: { seriesId: string | null; churchId: string; departmentId: string | null; submittedById: string; type: string; label: string; description: string | null; amount: unknown; occurrenceNumber: number | null }
) {
  if (!current.seriesId) return;
  const series = await tx.financialSeries.findUnique({ where: { id: current.seriesId } });
  if (series?.status !== "ACTIVE") return;

  const nextDate = new Date(series.nextOccurrenceDate);
  if (series.recurrenceUnit === "WEEK") {
    nextDate.setDate(nextDate.getDate() + series.recurrenceEvery * 7);
  } else {
    nextDate.setMonth(nextDate.getMonth() + series.recurrenceEvery);
  }

  await tx.financialSeries.update({
    where: { id: series.id },
    data: { nextOccurrenceDate: nextDate },
  });

  const nextReq = await tx.financialRequest.create({
    data: {
      churchId:        current.churchId,
      departmentId:    series.departmentId, // toujours défini pour les séries
      submittedById:   current.submittedById,
      seriesId:        current.seriesId,
      occurrenceNumber: (current.occurrenceNumber ?? 1) + 1,
      type:            current.type as never,
      label:           current.label,
      description:     current.description,
      amount:          current.amount as never,
      status:          "SUBMITTED",
    },
    select: { id: true },
  });

  await createNotification(
    {
      userId:  current.submittedById,
      domain:  "accounting",
      type:    "ACCOUNTING_NEW_OCCURRENCE",
      title:   "Nouvelle occurrence créée",
      message: `Une nouvelle occurrence de "${current.label}" a été soumise automatiquement.`,
      link:    paths.accounting.request(nextReq.id),
    },
    { tx }
  );
}

async function notifySubmitter(
  req: { submittedById: string; id: string; label: string; amount: unknown; churchId: string },
  status: string,
  _churchId: string,
  priority?: string,
  priorityNote?: string,
  rejectionReason?: string
) {
  const urgentSuffix = priorityNote ? ` — ${priorityNote}` : "";
  let processingMessage = `Votre demande "${req.label}" est en cours de traitement. Elle sera traitée dans les meilleurs délais.`;
  if (priority === "URGENT") {
    processingMessage = `Votre demande "${req.label}" est en cours de traitement (priorité urgente${urgentSuffix}).`;
  }
  const messages: Record<string, string> = {
    PROCESSING: processingMessage,
    APPROVED:   `Votre demande "${req.label}" a été validée. Consultez le plan de paiement sur votre fiche.`,
    REJECTED:   `Votre demande "${req.label}" a été rejetée. Consultez le motif sur votre fiche.`,
    CANCELLED:  `Votre demande "${req.label}" a été annulée.`,
  };

  const titles: Record<string, string> = {
    PROCESSING: "Demande prise en charge",
    APPROVED:   "Demande validée ✓",
    REJECTED:   "Demande rejetée",
    CANCELLED:  "Demande annulée",
  };

  // Un seul email : le gabarit détaillé accompagne la notification, envoyé selon la préférence
  // du domaine "accounting" (spec 053) — sans lui, le helper enverrait son email générique en plus.
  // `||` et non `??` : une variable présente mais vide dans le .env ne doit pas produire un lien relatif
  const appUrl = process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";
  const [user, church] = await Promise.all([
    prisma.user.findUnique({ where: { id: req.submittedById }, select: { name: true, email: true } }),
    prisma.church.findUnique({ where: { id: req.churchId }, select: { name: true } }),
  ]);
  const amount = Number(req.amount).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
  const email = buildAccountingStatusEmail({
    userName:        user?.name ?? user?.email ?? "",
    requestLabel:    req.label,
    requestAmount:   amount,
    status:          status as "PROCESSING" | "APPROVED" | "REJECTED" | "CANCELLED",
    priority,
    priorityNote,
    rejectionReason,
    churchName:      church?.name ?? "Koinonia",
    requestUrl:      `${appUrl}${paths.accounting.request(req.id)}`,
  });

  await createNotification(
    {
      userId:  req.submittedById,
      domain:  "accounting",
      type:    `ACCOUNTING_${status}`,
      title:   titles[status] ?? "Mise à jour demande",
      message: messages[status] ?? `Statut mis à jour : ${status}`,
      link:    paths.accounting.request(req.id),
    },
    { email }
  );
}
