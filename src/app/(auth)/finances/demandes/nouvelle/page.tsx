import { getFinanceContext } from "@/lib/finance-access";
import SteeringNotice from "../../SteeringNotice";
import { requireAuth, getCurrentChurchId } from "@/lib/auth";
import { rolePermissions } from "@/lib/registry";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { assertOverageAllowed } from "@/modules/accounting";
import NewRequestForm from "./NewRequestForm";
import { paths } from "@/lib/paths";

type SelectableDepartment = { id: string; name: string; function: string | null; ministry: { name: string } };

const departmentSelect = { id: true, name: true, function: true, ministry: { select: { name: true } } } as const;
const departmentOrder = [{ ministry: { name: "asc" as const } }, { name: "asc" as const }];

async function churchDepartments(churchId: string): Promise<SelectableDepartment[]> {
  return prisma.department.findMany({
    where: { ministry: { churchId } },
    select: departmentSelect,
    orderBy: departmentOrder,
  });
}

/**
 * Départements proposés hors administration :
 * - MINISTER → tous les départements de ses ministères
 * - DEPARTMENT_HEAD → ses départements assignés uniquement
 */
async function assignedDepartments(userId: string, churchId: string, isMinister: boolean): Promise<SelectableDepartment[]> {
  const userRoles = await prisma.userChurchRole.findMany({
    where: { userId, churchId },
    include: {
      departments: {
        include: {
          department: { select: departmentSelect },
        },
      },
    },
  });

  if (!isMinister) {
    // DEPARTMENT_HEAD : ses départements assignés
    return userRoles
      .flatMap((r) => r.departments.map((d) => d.department))
      .filter((d, i, arr) => arr.findIndex((x) => x.id === d.id) === i)
      .sort((a, b) => a.name.localeCompare(b.name));
  }
  // Ministères assignés à cet utilisateur
  const ministryIds = userRoles.map((r) => r.ministryId).filter(Boolean) as string[];
  if (ministryIds.length === 0) return [];
  return prisma.department.findMany({
    where: { ministryId: { in: ministryIds } },
    select: departmentSelect,
    orderBy: departmentOrder,
  });
}

/**
 * Départements disponibles : tous ceux de l'église pour l'administration ou un profil pastoral,
 * sinon ceux du rôle — et, à défaut d'en trouver, tous ceux de l'église.
 */
async function selectableDepartments(userId: string, churchId: string, isAdmin: boolean, isMinister: boolean) {
  if (isAdmin) return churchDepartments(churchId);
  const departments = await assignedDepartments(userId, churchId, isMinister);
  // Fallback : si aucun département trouvé, tous les départements de l'église
  return departments.length > 0 ? departments : churchDepartments(churchId);
}

/**
 * « Corriger la demande » : pré-remplit le formulaire depuis la demande rejetée —
 * uniquement la sienne, dans l'église courante, et encore à l'état REJECTED.
 */
async function loadCorrection(correctionOf: string | undefined, churchId: string, userId: string) {
  if (!correctionOf) return null;
  const original = await prisma.financialRequest.findFirst({
    where: { id: correctionOf, churchId, submittedById: userId, status: "REJECTED" },
    select: {
      id: true,
      type: true,
      departmentId: true,
      label: true,
      description: true,
      amount: true,
      _count: { select: { attachments: true } },
    },
  });
  if (!original) return null;
  return {
    id: original.id,
    type: original.type,
    departmentId: original.departmentId,
    label: original.label,
    description: original.description,
    amount: original.amount.toString(),
    attachmentCount: original._count.attachments,
  };
}

/**
 * « Modifier » (spec 098) : sa propre demande, dans l'église courante, encore en attente. Une
 * note issue de la navette garde montant, type et département ; une occurrence de série garde
 * un département ; un complément reste une note de frais.
 */
async function loadEdit(requestId: string | undefined, churchId: string, userId: string) {
  if (!requestId) return null;
  const req = await prisma.financialRequest.findFirst({
    where: { id: requestId, churchId, submittedById: userId },
    select: {
      id: true,
      status: true,
      type: true,
      departmentId: true,
      label: true,
      description: true,
      amount: true,
      seriesId: true,
      overageOfJustificationId: true,
      shuttleNature: true,
      shuttleVendor: true,
      shuttleLiters: true,
      shuttleKm: true,
      shuttleReimbursedEntry: { select: { id: true } },
      shuttleImportedEntry: { select: { id: true } },
    },
  });
  if (!req) return null;
  if (req.status !== "SUBMITTED") redirect(paths.accounting.request(req.id));
  return {
    id: req.id,
    type: req.type,
    departmentId: req.departmentId,
    label: req.label,
    description: req.description,
    amount: req.amount.toString(),
    fromShuttle: !!(req.shuttleReimbursedEntry || req.shuttleImportedEntry),
    inSeries: !!req.seriesId,
    isComplement: !!req.overageOfJustificationId,
    shuttleNature: req.shuttleNature,
    shuttleVendor: req.shuttleVendor,
    shuttleLiters: req.shuttleLiters,
    shuttleKm: req.shuttleKm,
  };
}

/** « Demander le complément » (spec 078) : seulement le demandeur, et s'il reste un dépassement. */
async function loadComplement(justificationId: string | undefined, churchId: string, userId: string) {
  if (!justificationId) return null;
  try {
    const { justification, remaining } = await assertOverageAllowed(justificationId, { userId, churchId, manage: false, scope: [] });
    if (remaining <= 0) return null;
    const first = justification.requests[0];
    return { justificationId, label: first?.label ?? "Avance", departmentId: first?.departmentId ?? null, remaining };
  } catch {
    return null;
  }
}

export default async function NewAccountingRequestPage({
  searchParams,
}: {
  readonly searchParams: Promise<{ correctionOf?: string; from?: string; complement?: string; modifier?: string }>;
}) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) redirect(paths.accounting.requests());
  // Une demande se dépose dans sa propre église, jamais dans celle dont on tient les comptes (spec 107).
  const { steering } = await getFinanceContext(session);
  if (steering) return <SteeringNotice title="Une demande se dépose dans votre église" churchName={steering.churchName} />;
  const { from, correctionOf, modifier, complement: complementOf } = await searchParams;
  const fromRequests = from === "requests";

  // Vérifier la permission de soumission (rôle ou profil pastoral)
  const roles = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .map((r) => r.role);
  const perms = new Set(roles.flatMap((r: string) => rolePermissions[r as keyof typeof rolePermissions] ?? []));
  const isPastoral = (session.user.pastoralChurchIds ?? []).includes(churchId);

  // Modifier sa propre demande (spec 098) est permis sans droit de soumission : une note issue de
  // la navette peut appartenir à un STAR.
  const edit = await loadEdit(modifier, churchId, session.user.id!);
  if (!edit && !perms.has("accounting:submit") && !isPastoral) {
    redirect(paths.accounting.requests());
  }

  const isAdmin = perms.has("accounting:manage") || isPastoral;
  const departments = await selectableDepartments(session.user.id!, churchId, isAdmin, roles.includes("MINISTER"));
  const correction = edit ? null : await loadCorrection(correctionOf, churchId, session.user.id!);
  const complement = edit || correction ? null : await loadComplement(complementOf, churchId, session.user.id!);

  // Le département actuel reste proposé même s'il n'est plus dans le périmètre du demandeur.
  if (edit?.departmentId && !departments.some((d) => d.id === edit.departmentId)) {
    const current = await prisma.department.findFirst({
      where: { id: edit.departmentId, ministry: { churchId } },
      select: departmentSelect,
    });
    if (current) departments.unshift(current);
  }

  let redirectTo = fromRequests ? paths.requests() : paths.accounting.requests();
  if (edit) redirectTo = paths.accounting.request(edit.id);

  let title = "Nouvelle demande financière";
  if (edit) title = "Modifier la demande financière";
  else if (correction) title = "Corriger la demande financière";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <PageHeader title={title} />
      <NewRequestForm
        departments={departments}
        correction={correction}
        complement={complement}
        edit={edit}
        redirectTo={redirectTo}
      />
    </div>
  );
}
