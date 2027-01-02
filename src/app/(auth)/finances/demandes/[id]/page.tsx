import { requireAuth } from "@/lib/auth";
import { financeChurchFor, getFinanceContext } from "@/lib/finance-access";
import { registry } from "@/lib/registry";
import { prisma } from "@/lib/prisma";
import { forbidden, notFound } from "next/navigation";
import { getAccountingDepartmentScope, getAccountingPermissions, getRequestJustification, isJustificationClaimable, isRequestArchived } from "@/modules/accounting";
import { requireTreasuryAccess } from "@/modules/treasury/auth";
import { Alert } from "@/components/ui";
import RequestDetail from "./RequestDetail";

export default async function AccountingRequestDetailPage({
  params,
}: {
  readonly params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await requireAuth();
  // Église de la demande si la personne y est ou en tient les comptes (spec 107) : un lien de
  // notification s'ouvre sans changer les comptes affichés.
  const target = await prisma.financialRequest.findUnique({ where: { id }, select: { churchId: true, church: { select: { name: true } } } });
  const churchId = await financeChurchFor(session, target?.churchId);
  if (!churchId) return <p className="p-4 text-ink-muted">Aucune église sélectionnée.</p>;

  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId).map((r) => r.role);
  const { permissions: perms, delegatedReader } = await getAccountingPermissions(session, churchId);
  const isPastoral = (session.user.pastoralChurchIds ?? []).includes(churchId);
  if (!perms.has("accounting:view") && !isPastoral) {
    forbidden();
  }

  const req = await prisma.financialRequest.findUnique({
    where: { id },
    include: {
      department:   { select: { id: true, name: true, function: true, ministry: { select: { name: true } } } },
      submittedBy:  { select: { id: true, name: true, email: true } },
      processedBy:  { select: { id: true, name: true } },
      payments:     { orderBy: { scheduledDate: "asc" }, include: { releasedBy: { select: { id: true, name: true } } } },
      attachments:  true,
      series:       { select: { id: true, label: true, recurrenceEvery: true, recurrenceUnit: true, status: true } },
      correctionOf: { select: { id: true, label: true, status: true } },
      corrections:  { select: { id: true, label: true, status: true, createdAt: true }, orderBy: { createdAt: "desc" } },
      shuttleReimbursedEntry: { select: { id: true } },
      shuttleImportedEntry:   { select: { id: true } },
    },
  });

  if (req?.churchId !== churchId) return notFound();

  const canManage = perms.has("accounting:manage");
  const isOwn = req.submittedById === session.user.id!;

  // Scope : gestionnaires voient tout ; propriétaire aussi ; sinon vérifier le périmètre
  const isMinister = roles.includes("MINISTER");
  let readOnly = false;
  if (!canManage && !isOwn) {
    const userRoles = await prisma.userChurchRole.findMany({
      where: { userId: session.user.id!, churchId },
      include: { departments: { select: { departmentId: true } } },
    });
    let allowedDeptIds: string[];
    if (isMinister) {
      const ministryIds = userRoles.map((r) => r.ministryId).filter(Boolean) as string[];
      const depts = ministryIds.length > 0
        ? await prisma.department.findMany({ where: { ministryId: { in: ministryIds } }, select: { id: true } })
        : [];
      allowedDeptIds = depts.map((d) => d.id);
    } else {
      allowedDeptIds = userRoles.flatMap((r) => r.departments.map((d) => d.departmentId));
    }
    const inScope = !!req.departmentId && allowedDeptIds.includes(req.departmentId);
    // Lecture pastorale (spec 092, exception 3) ou consultation déléguée (spec 107) : toute demande
    // de l'église, en lecture seule.
    if (!inScope && !isPastoral && !delegatedReader) return notFound();
    readOnly = !inScope;
  }

  // Prisma returns Decimal objects for amount fields — serialize before passing to Client Component
  const serialized = {
    ...req,
    // Lecture pastorale : ni email du demandeur, ni clé de stockage des pièces.
    ...(readOnly
      ? {
          submittedBy: { ...req.submittedBy, email: null },
          attachments: req.attachments.map((a) => ({ id: a.id, filename: a.filename, mimeType: a.mimeType, size: a.size })),
        }
      : {}),
    amount: req.amount.toString(),
    depositReturnedAmount: req.depositReturnedAmount?.toString() ?? null,
    payments: req.payments.map((p) => ({
      ...p,
      amount:         p.amount.toString(),
      releasedAmount: p.releasedAmount?.toString() ?? null,
    })),
  };

  // Comptes de trésorerie proposés à la remise d'un paiement (spec 076), si le module est actif.
  const treasuryAccounts =
    canManage && registry.has("treasury") && (await requireTreasuryAccess(churchId, "read").then(() => true, () => false))
      ? (await import("@/modules/treasury").then((m) => m.listAccounts(churchId, { includeArchived: false }))).map((a) => ({ id: a.id, name: a.name }))
      : [];

  // Justificatifs après la remise des fonds (spec 078), avec le périmètre de la compta.
  const justification = readOnly ? null : await getRequestJustification(req.id, {
    userId: session.user.id!,
    churchId,
    manage: canManage,
    scope: await getAccountingDepartmentScope(session, churchId),
  });

  const submitterActive =
    (await prisma.userChurchRole.count({ where: { userId: req.submittedById, churchId } })) > 0;

  const otherAccounts = (await getFinanceContext(session)).churchId !== churchId;

  return (
    <div className="flex flex-col gap-4">
      {otherAccounts && (
        <Alert tone="info" title={`Demande de ${target?.church.name}.`}>
          Ces comptes ne sont pas ceux que l&apos;espace Finances affiche en ce moment.
        </Alert>
      )}
      <RequestDetail
        key={`${req.attachments.length}-${req.pieceRequestCount}-${req.pieceRequestedAt?.getTime() ?? 0}`}
        submitterActive={submitterActive}
        request={serialized}
        canManage={canManage}
        isOwn={isOwn}
        readOnly={readOnly}
        treasuryAccounts={treasuryAccounts}
        justification={justification}
        archived={isRequestArchived({ ...req, justification: justification ? { status: justification.status } : null })}
        claimable={
          canManage &&
          isJustificationClaimable({
            ...req,
            hasAttachment: req.attachments.length > 0,
            departmentFunction: req.department?.function ?? null,
            fromShuttle: !!(req.shuttleReimbursedEntry || req.shuttleImportedEntry),
            isOverage: !!req.overageOfJustificationId,
          })
        }
      />
    </div>
  );
}
