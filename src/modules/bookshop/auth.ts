import type { Session } from "next-auth";
import { notFound } from "next/navigation";
import type { PrismaClient } from "@/generated/prisma/client";
import { ApiError } from "@/lib/errors";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { DEPT_FN } from "@/lib/department-functions";
import { BOOKSHOP_SCREENS, type BookshopCapability, type BookshopScreen } from "./space";

type Db = Pick<PrismaClient, "department" | "memberUserLink" | "memberDepartment">;

/** Capacités effectives d'un compte sur la librairie d'une église (spec 097). */
export interface BookshopAccess extends Record<BookshopCapability, boolean> {
  /** Membre (fiche STAR liée) ou responsable/adjoint d'un département LIBRAIRIE. */
  team: boolean;
  /** Responsable ou adjoint (`user_departments`) d'un département LIBRAIRIE. */
  lead: boolean;
}

async function defaultDb(): Promise<Db> {
  return (await import("@/lib/prisma")).prisma;
}

/**
 * Droits d'un compte sur la librairie de `churchId`, résolus côté serveur à chaque appel : un
 * retrait du département vaut dès la requête suivante. Permissions de rôle dans cette église,
 * plus l'équipe (fonction de département LIBRAIRIE, ADR-0014) : ses membres vendent, consultent
 * et commandent ; ses responsables et adjoints gèrent et tiennent la trésorerie (décision du
 * 2026-12-04). Contrairement à la navette, le Ministre du
 * ministère n'est **pas** compté : la caisse ne s'ouvre qu'à des personnes nommées.
 */
export async function getBookshopAccess(session: Session, churchId: string, db?: Db): Promise<BookshopAccess> {
  if (session.user.isSuperAdmin) {
    return { view: true, sell: true, manage: true, treasury: true, order: true, team: false, lead: false };
  }
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  const { rolePermissions } = await import("@/lib/registry");
  const perms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));

  db ??= await defaultDb();
  const departments = await db.department.findMany({
    where: { function: DEPT_FN.LIBRAIRIE, ministry: { churchId } },
    select: { id: true },
  });
  const deptIds = departments.map((d) => d.id);
  const deptIdSet = new Set(deptIds);

  const lead = deptIds.length > 0 && roles.some((r) => r.departments.some((d) => deptIdSet.has(d.department.id)));
  let team = lead;
  if (!team && deptIds.length > 0) {
    const link = await db.memberUserLink.findUnique({
      where: { userId_churchId: { userId: session.user.id!, churchId } },
      select: { memberId: true },
    });
    if (link) {
      const count = await db.memberDepartment.count({
        where: { memberId: link.memberId, departmentId: { in: deptIds } },
      });
      team = count > 0;
    }
  }

  return {
    view: perms.has("bookshop:view") || team,
    sell: perms.has("bookshop:sell") || team,
    manage: perms.has("bookshop:manage") || lead,
    treasury: perms.has("bookshop:treasury") || lead,
    order: perms.has("bookshop:order") || team,
    team,
    lead,
  };
}

/** Au moins une capacité : l'entrée « Librairie » existe pour ce compte. */
export function hasBookshopAccess(access: BookshopAccess): boolean {
  return access.view || access.sell || access.manage || access.treasury || access.order;
}

/** Entrée « Librairie » visible : module actif et au moins une capacité. Faux en cas d'erreur. */
export async function isBookshopVisible(session: Session, churchId: string | null | undefined): Promise<boolean> {
  if (!churchId) return false;
  const { registry } = await import("@/lib/registry");
  if (!registry.has("bookshop")) return false;
  const access = await getBookshopAccess(session, churchId).catch(() => null);
  return !!access && hasBookshopAccess(access);
}

/**
 * Écrans de la librairie ouverts à ce compte (lot 8d, recherche ⌘K) : même table que l'accueil
 * à cartes et les gardes. Vide sans module, sans église ou en cas d'erreur.
 */
export async function visibleBookshopScreens(
  session: Session,
  churchId: string | null | undefined
): Promise<{ href: string; label: string }[]> {
  if (!churchId) return [];
  const { registry } = await import("@/lib/registry");
  if (!registry.has("bookshop")) return [];
  const access = await getBookshopAccess(session, churchId).catch(() => null);
  if (!access || !hasBookshopAccess(access)) return [];
  return Object.values(BOOKSHOP_SCREENS)
    .filter((s) => s.can(access))
    .map((s) => ({ href: s.href(), label: s.title }));
}

/**
 * Garde d'une page de la librairie, dans l'église courante. Sans droit — ou sans église —
 * l'adresse répond comme inexistante (`notFound`), sans révéler qu'il y a une librairie.
 * `screen` absent : accueil, ouvert dès qu'une capacité existe.
 */
export async function requireBookshopPage(screen?: BookshopScreen) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) notFound();
  const access = await getBookshopAccess(session, churchId);
  const allowed = screen ? BOOKSHOP_SCREENS[screen].can(access) : hasBookshopAccess(access);
  if (!allowed) notFound();
  // Mode reprise (lot 2) : l'écran ne propose aucun geste d'écriture (refusé en 409 sinon).
  const { bookshopImportState } = await import("./services/import-mode");
  const writable = !(await bookshopImportState(churchId)).importing;
  return { session, churchId, access, writable };
}

/**
 * Garde d'API dans l'église `churchId` (église courante, ou **celle de l'objet** pour une route
 * qui en vise un). Sans aucune capacité : 404 (la librairie n'est pas révélée) ; capacité
 * insuffisante : 403.
 */
export async function requireBookshop(capability: BookshopCapability | readonly BookshopCapability[], churchId: string) {
  const session = await requireAuth();
  const { registry } = await import("@/lib/registry");
  if (!registry.has("bookshop")) throw new ApiError(404, "Introuvable");
  const access = await getBookshopAccess(session, churchId);
  if (!hasBookshopAccess(access)) throw new ApiError(404, "Introuvable");
  const wanted = typeof capability === "string" ? [capability] : capability;
  if (!wanted.some((c) => access[c])) throw new ApiError(403, "Droits insuffisants");
  return { session, churchId, access };
}

/** Même garde, dans l'église courante. Plusieurs capacités : l'une d'elles suffit. */
export async function requireCurrentBookshop(capability: BookshopCapability | readonly BookshopCapability[]) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  return requireBookshop(capability, churchId);
}
