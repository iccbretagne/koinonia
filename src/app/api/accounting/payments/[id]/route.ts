import { requireAuth } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import { prisma } from "@/lib/prisma";
import { successResponse, errorResponse, ApiError } from "@/lib/api-utils";
import { notifyJustificationOpened, openJustificationIfDue } from "@/modules/accounting";
import { accountingAccessFor } from "../../_access";
import { resolveTreasuryAccount } from "../../_treasury";
import { buildAccountingPaymentEmail } from "@/lib/email";
import { createNotification } from "@/lib/notifications";
import { releaseSchema } from "./contract";
import { paths } from "@/lib/paths";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    const payment = await prisma.financialPayment.findUnique({
      where: { id },
      include: { request: { select: { churchId: true, label: true, submittedById: true, amount: true } } },
    });
    const { churchId, permissions } = await accountingAccessFor(session, payment?.request.churchId);
    if (!permissions.has("accounting:manage")) throw new ApiError(403, "Accès refusé");
    if (payment?.request.churchId !== churchId) throw new ApiError(404, "Paiement introuvable");
    if (payment.releasedAt) throw new ApiError(400, "Ce paiement a déjà été confirmé");

    const body = releaseSchema.parse(await request.json());
    const planned = Number(payment.amount);
    const released = body.releasedAmount;

    if (released > planned) {
      throw new ApiError(400, `Le montant remis (${released} €) ne peut pas dépasser le montant prévu (${planned} €)`);
    }

    const treasuryAccountId = await resolveTreasuryAccount(churchId, body.treasuryAccountId, new Date(body.releasedAt));

    const isPartial = released < planned;
    const remainder = Number((planned - released).toFixed(2));

    const result = await prisma.$transaction(async (tx) => {
      // Prise conditionnelle : deux confirmations simultanées ne comptent qu'une remise.
      const taken = await tx.financialPayment.updateMany({
        where: { id, releasedAt: null },
        data: {
          releasedAt:     new Date(body.releasedAt),
          releasedAmount: released,
          releasedById:   session.user.id!,
          note:           body.note ?? payment.note,
          treasuryAccountId,
        },
      });
      if (taken.count !== 1) throw new ApiError(409, "Ce paiement vient d'être confirmé par quelqu'un d'autre. Rechargez la page.");
      const updated = await tx.financialPayment.findUniqueOrThrow({ where: { id } });

      // Si remise partielle → créer une tranche résiduelle non confirmée
      let residual = null;
      if (isPartial) {
        residual = await tx.financialPayment.create({
          data: {
            requestId:     payment.requestId,
            amount:        remainder,
            scheduledDate: new Date(body.releasedAt), // à planifier par la comptable
            note:          `Solde restant de la tranche partiellement versée le ${new Date(body.releasedAt).toLocaleDateString("fr-FR")}`,
          },
        });
      }

      // Dernier versement confirmé : les justificatifs sont attendus (spec 078).
      const opened = await openJustificationIfDue(payment.requestId, tx);

      return { updated, residual, opened };
    });

    await logAudit({
      userId: session.user.id!,
      churchId,
      action: "UPDATE",
      entityType: "FinancialRequest",
      entityId: payment.requestId,
      details: { action: "release", paymentId: id, releasedAmount: released, plannedAmount: planned, treasuryAccountId },
    });

    // Notif demandeur : in-app + email détaillé (un seul), selon sa préférence du domaine
    // "accounting" (spec 053).
    const partialMsg = isPartial
      ? ` (partiel : ${released} € sur ${planned} €, solde de ${remainder} € reporté)`
      : "";
    // `||` et non `??` : une variable présente mais vide dans le .env ne doit pas produire un lien relatif
    const appUrl = process.env.APP_URL || process.env.AUTH_URL || process.env.NEXTAUTH_URL || "http://localhost:3000";
    const [trancheNumber, user, church] = await Promise.all([
      prisma.financialPayment.count({
        where: { requestId: payment.requestId, scheduledDate: { lte: payment.scheduledDate } },
      }),
      prisma.user.findUnique({ where: { id: payment.request.submittedById }, select: { name: true, email: true } }),
      prisma.church.findUnique({ where: { id: churchId }, select: { name: true } }),
    ]);
    const fmt = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
    const email = buildAccountingPaymentEmail({
      userName:       user?.name ?? user?.email ?? "",
      requestLabel:   payment.request.label,
      trancheNumber,
      releasedAmount: fmt(released),
      plannedAmount:  fmt(planned),
      isPartial,
      residualAmount: isPartial ? fmt(remainder) : undefined,
      churchName:     church?.name ?? "Koinonia",
      requestUrl:     `${appUrl}${paths.accounting.request(payment.requestId)}`,
    });
    await createNotification(
      {
        userId:  payment.request.submittedById,
        domain:  "accounting",
        type:    "ACCOUNTING_PAYMENT_RELEASED",
        title:   "Fonds remis",
        message: `Un paiement pour "${payment.request.label}" a été confirmé remis${partialMsg}.`,
        link:    paths.accounting.request(payment.requestId),
      },
      { email }
    );

    if (result.opened) await notifyJustificationOpened(result.opened);

    return successResponse({ updated: result.updated, residual: result.residual });
  } catch (error) {
    return errorResponse(error);
  }
}
