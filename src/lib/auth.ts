import NextAuth, { type Session } from "next-auth";
import Google from "next-auth/providers/google";
import { PrismaAdapter } from "@auth/prisma-adapter";
import { prisma } from "./prisma";
import type { Role } from "@/generated/prisma/client";
import { DEPT_FN } from "@/lib/department-functions";
import { getFunctionDepartmentIds } from "@/lib/function-departments";
import { redirect } from "next/navigation";
import { forbiddenError } from "./forbidden";
import { paths } from "./paths";
import { PATHNAME_HEADER } from "./request-pathname";
import { keepTillExpiry, tillVerdict, TILL_SCOPE } from "./till-session";

/**
 * Le mode de connexion développement (choix d'un compte de test généré par
 * `npm run db:seed:dev`, sans mot de passe ni service externe — voir
 * `POST /api/auth/dev-login`) n'est actif que si les DEUX conditions suivantes
 * sont réunies : `AUTH_DEV_LOGIN=true` ET `NODE_ENV` différent de `"production"`.
 * Double garde volontaire — même si `AUTH_DEV_LOGIN` fuitait dans une configuration
 * de production, `NODE_ENV=production` (toujours positionné par le build/déploiement,
 * voir docs/production.md) bloque quand même son activation.
 *
 * Ce mode n'est PAS un provider NextAuth : un provider Credentials force une session
 * JWT, incompatible avec la stratégie de session "database" utilisée ici pour Google
 * (voir plan.md, section Décisions). La route `dev-login` crée directement une ligne
 * `Session` via Prisma, exactement comme le ferait l'adapter pour une connexion Google —
 * le provider Google et la stratégie de session restent donc strictement inchangés.
 */
export function isDevLoginEnabled(env: { AUTH_DEV_LOGIN?: string; NODE_ENV?: string }) {
  return env.AUTH_DEV_LOGIN === "true" && env.NODE_ENV !== "production";
}

const SUPER_ADMIN_EMAILS = new Set(
  (process.env.SUPER_ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
);

/**
 * Vérifie si un email est dans la liste SUPER_ADMIN_EMAILS (var d'env).
 *
 * USAGE RESTREINT : uniquement dans les callbacks NextAuth (signIn + session fallback).
 * Ne pas utiliser pour des contrôles d'accès API — utiliser session.user.isSuperAdmin (DB-backed).
 */
function isBootstrapSuperAdminEmail(email: string): boolean {
  return SUPER_ADMIN_EMAILS.has(email.toLowerCase());
}

declare module "next-auth" {
  interface Session {
    /** Session de caisse (ADR-0037) : librairie seulement, voir `auth()`. */
    till?: boolean;
    user: {
      id: string;
      email: string;
      name: string | null;
      displayName: string | null;
      image: string | null;
      isSuperAdmin: boolean;
      hasSeenTour: boolean;
      pastoralProfileId: string | null;
      pastoralChurchIds: string[];
      churchRoles: {
        id: string;
        churchId: string;
        role: Role;
        ministryId: string | null;
        church: { id: string; name: string; slug: string };
        departments: {
          department: { id: string; name: string };
        }[];
        /**
         * Entrée non persistée en base : rôle Secrétaire d'un membre d'un département de
         * fonction Secrétariat (spec 045), ou rôle Super Admin dans une église où le
         * Super Admin n'a pas de ligne `UserChurchRole` à ce titre. Ne jamais
         * proposer au retrait/à la modification comme un rôle réel.
         */
        virtual?: boolean;
      }[];
    };
  }
}

export const SESSION_COOKIE_NAME = "authjs.session-token";

const nextAuth = NextAuth({
  adapter: keepTillExpiry(PrismaAdapter(prisma), (sessionToken) => prisma.session.findUnique({ where: { sessionToken } })),
  // Nécessaire derrière un reverse proxy (Traefik, nginx) pour que l'URL de
  // callback OAuth soit construite à partir du Host header et non de l'URL
  // interne — sans ça, la validation PKCE/nonce peut échouer avec une erreur
  // "unexpected iss" sur le callback Google.
  trustHost: true,
  providers: [
    Google({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      allowDangerousEmailAccountLinking: true,
    }),
  ],
  pages: {
    signIn: "/",
  },
  callbacks: {
    async signIn({ user }) {
      if (!user.email || !user.id) return true;

      if (isBootstrapSuperAdminEmail(user.email)) {
        // On first-ever sign-in the User row may not exist yet (PrismaAdapter
        // creates it after the signIn callback returns). We wrap everything in
        // a try-catch so sign-in isn't blocked. The session callback falls back
        // to the email check for isSuperAdmin, and these DB writes will succeed
        // on the next sign-in.
        try {
          await prisma.user.update({
            where: { id: user.id },
            data: { isSuperAdmin: true },
          });

          const churches = await prisma.church.findMany();
          for (const church of churches) {
            await prisma.userChurchRole.upsert({
              where: {
                userId_churchId_role: {
                  userId: user.id,
                  churchId: church.id,
                  role: "SUPER_ADMIN",
                },
              },
              update: {},
              create: {
                userId: user.id,
                churchId: church.id,
                role: "SUPER_ADMIN",
              },
            });
          }
        } catch {
          // User not yet created by adapter — skip, will be set on next login
        }
      }

      return true;
    },
    // OAuth tokens (access_token, refresh_token) are stored by PrismaAdapter in
    // the accounts table but are intentionally never exposed here — we only use
    // Google for authentication, not for API access.
    async session({ session, user }) {
      session.user.id = user.id;
      // La ligne `Session` est transmise telle quelle par Auth.js, colonne `scope` comprise.
      session.till = (session as { scope?: string | null }).scope === TILL_SCOPE;
      await fillSessionUser(session.user, user.id, user.email);
      return session;
    },
  },
});

export const { handlers, signIn, signOut } = nextAuth;

/**
 * Session de la requête. Seule lecture de la session côté serveur : c'est ici qu'une session de
 * caisse (ADR-0037) est limitée à la librairie. Ailleurs, une page ramène à la caisse et une API
 * répond comme sans session. L'adresse vient du proxy, jamais du navigateur.
 */
export async function auth(): Promise<Session | null> {
  const session = await nextAuth.auth();
  if (!session?.till) return session;
  const { headers } = await import("next/headers");
  const verdict = tillVerdict((await headers()).get(PATHNAME_HEADER));
  if (verdict === "redirect") redirect(paths.bookshop.caisse());
  return verdict === "allow" ? session : null;
}

// ── Construction de la session (callback `session` ci-dessus) ─────────────────

/**
 * Remplit les champs Koinonia d'une session (rôles par église, départements, accès pastoral).
 * Seule construction de la session : le callback NextAuth et le serveur MCP (spec 081), qui
 * reconstruit la session d'un compte à chaque appel, passent tous deux par ici.
 */
async function fillSessionUser(target: Session["user"], userId: string, email: string | null | undefined) {
  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { displayName: true, isSuperAdmin: true, hasSeenTour: true },
  });
  target.displayName = dbUser?.displayName ?? null;
  target.isSuperAdmin = dbUser?.isSuperAdmin || isBootstrapSuperAdminEmail(email ?? "");
  target.hasSeenTour = dbUser?.hasSeenTour ?? false;

  const churchRoles = await loadChurchRoles(userId);
  const ministerDeptMap = await loadMinisterDepartments(churchRoles);
  const { starDeptMap, secretariatChurchIds } = await loadLinkedDepartments(userId, churchRoles);

  const pastoral = await loadPastoralAccess(userId, email);
  target.pastoralProfileId = pastoral.pastoralProfileId;
  target.pastoralChurchIds = pastoral.pastoralChurchIds;

  target.churchRoles = churchRoles.map((cr) => ({
    ...cr,
    ministryId: cr.ministry?.id ?? null,
    departments: withExtraDepartments(cr.departments, ministerDeptMap.get(cr.id) ?? starDeptMap.get(cr.id)),
  }));
  addVirtualSecretaryRoles(target.churchRoles, churchRoles, secretariatChurchIds);
  if (target.isSuperAdmin) await addVirtualSuperAdminRoles(target.churchRoles);
}

/**
 * Session d'un compte reconstruite depuis la base, hors navigateur (serveur MCP, spec 081) :
 * mêmes rôles et départements que la session NextAuth. `null` si le compte n'existe plus.
 */
export async function buildSessionForUser(userId: string): Promise<Session | null> {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true, name: true, image: true } });
  if (!user) return null;
  const session = {
    user: { id: user.id, email: user.email, name: user.name, image: user.image },
    expires: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
  } as Session;
  await fillSessionUser(session.user, user.id, user.email);
  return session;
}

type SessionDept = { id: string; name: string };

function loadChurchRoles(userId: string) {
  return prisma.userChurchRole.findMany({
    where: { userId },
    include: {
      church: { select: { id: true, name: true, slug: true } },
      ministry: { select: { id: true } },
      departments: {
        include: {
          department: { select: { id: true, name: true } },
        },
      },
    },
  });
}

type ChurchRoleRow = Awaited<ReturnType<typeof loadChurchRoles>>[number];

/** Rôles MINISTER rattachés à un ministère : tous les départements de ce ministère. */
async function loadMinisterDepartments(churchRoles: ChurchRoleRow[]): Promise<Map<string, SessionDept[]>> {
  const ministerDeptMap = new Map<string, SessionDept[]>();
  const ministerRoles = churchRoles.filter((cr) => cr.role === "MINISTER" && cr.ministryId);
  const ministerDepts = await Promise.all(
    ministerRoles.map((cr) =>
      prisma.department.findMany({
        where: { ministryId: cr.ministryId! },
        select: { id: true, name: true },
      })
    )
  );
  ministerRoles.forEach((cr, i) => ministerDeptMap.set(cr.id, ministerDepts[i]));
  return ministerDeptMap;
}

/**
 * Départements de la fiche STAR liée, par église. Ils complètent le rôle STAR, et la même
 * liaison détecte l'appartenance à l'équipe Secrétariat (spec 045), indépendamment du rôle
 * détenu : un Faiseur de Disciples ou un Reporter membre de ce département doit être détecté
 * au même titre qu'un STAR — d'où une résolution par église (et non filtrée sur
 * `role === "STAR"`).
 */
async function loadLinkedDepartments(
  userId: string,
  churchRoles: ChurchRoleRow[]
): Promise<{ starDeptMap: Map<string, SessionDept[]>; secretariatChurchIds: Set<string> }> {
  const starDeptMap = new Map<string, SessionDept[]>();
  const secretariatChurchIds = new Set<string>();
  const distinctChurchIds = Array.from(new Set(churchRoles.map((cr) => cr.churchId)));
  const links = await Promise.all(
    distinctChurchIds.map((churchId) =>
      prisma.memberUserLink.findUnique({
        where: { userId_churchId: { userId, churchId } },
        include: {
          member: {
            include: {
              departments: {
                include: {
                  department: { select: { id: true, name: true, function: true } },
                },
              },
            },
          },
        },
      })
    )
  );
  for (const [i, churchId] of distinctChurchIds.entries()) {
    const link = links[i];
    if (!link) continue;
    const departments = link.member.departments.map((d) => d.department);
    const starRole = churchRoles.find((cr) => cr.role === "STAR" && cr.churchId === churchId);
    if (starRole) starDeptMap.set(starRole.id, departments.map(({ id, name }) => ({ id, name })));
    if (departments.some((d) => d.function === DEPT_FN.SECRETARIAT)) secretariatChurchIds.add(churchId);
  }
  return { starDeptMap, secretariatChurchIds };
}

/**
 * Profils pastoraux (multi-église) : par userId, puis par email (auto-liaison), plus les
 * églises supervisées par ces profils.
 */
async function loadPastoralAccess(
  userId: string,
  email: string | null | undefined
): Promise<{ pastoralProfileId: string | null; pastoralChurchIds: string[] }> {
  const pastoralProfiles = await prisma.pastoralProfile.findMany({
    where: { userId },
    select: { id: true, churchId: true },
  });
  if (email) {
    const unlinkedByEmail = await prisma.pastoralProfile.findMany({
      where: { email, userId: null },
      select: { id: true, churchId: true },
    });
    if (unlinkedByEmail.length > 0) {
      await prisma.pastoralProfile.updateMany({
        where: { id: { in: unlinkedByEmail.map((p) => p.id) } },
        data: { userId },
      });
      const existingIds = new Set(pastoralProfiles.map((p) => p.id));
      pastoralProfiles.push(...unlinkedByEmail.filter((p) => !existingIds.has(p.id)));
    }
  }
  const profileIds = pastoralProfiles.map((p) => p.id);
  const supervisedChurchIds = profileIds.length > 0
    ? (await prisma.church.findMany({
        where: { supervisorProfileId: { in: profileIds } },
        select: { id: true },
      })).map((c) => c.id)
    : [];
  const directChurchIds = new Set(pastoralProfiles.map((p) => p.churchId));
  return {
    pastoralProfileId: pastoralProfiles[0]?.id ?? null,
    pastoralChurchIds: [...directChurchIds, ...supervisedChurchIds.filter((id) => !directChurchIds.has(id))],
  };
}

/** Départements d'un rôle, complétés (sans doublon) par ceux du ministère ou de la fiche STAR. */
function withExtraDepartments(
  roleDepartments: ChurchRoleRow["departments"],
  extraDepts: SessionDept[] | undefined
): { department: SessionDept }[] {
  const departments = roleDepartments.map((d) => ({ department: d.department }));
  if (!extraDepts) return departments;
  const existingIds = new Set(departments.map((d) => d.department.id));
  for (const dept of extraDepts) {
    if (!existingIds.has(dept.id)) departments.push({ department: dept });
  }
  return departments;
}

/**
 * Parité des droits de l'équipe Secrétariat (spec 045, étape 1/2) : une entrée de rôle
 * SECRETARY non persistée, ajoutée pour chaque église où l'appartenance a été détectée, sauf
 * si un rôle SECRETARY réel existe déjà (idempotence). Elle ne porte ni ministryId ni
 * départements : elle n'existe que pour la matrice de permissions (voir ADR-0014, plan.md).
 */
function addVirtualSecretaryRoles(
  sessionRoles: Session["user"]["churchRoles"],
  churchRoles: ChurchRoleRow[],
  secretariatChurchIds: Set<string>
) {
  for (const churchId of secretariatChurchIds) {
    const hasRealSecretaryRole = sessionRoles.some((cr) => cr.churchId === churchId && cr.role === "SECRETARY");
    if (hasRealSecretaryRole) continue;
    const churchInfo =
      sessionRoles.find((cr) => cr.churchId === churchId)?.church ??
      churchRoles.find((cr) => cr.churchId === churchId)?.church;
    if (!churchInfo) continue;
    sessionRoles.push({
      id: `virtual-secretariat-${churchId}`,
      churchId,
      role: "SECRETARY",
      ministryId: null,
      church: churchInfo,
      departments: [],
      virtual: true,
    });
  }
}

export async function requireAuth() {
  const session = await auth();
  if (!session?.user) {
    throw new Error("UNAUTHORIZED");
  }
  return session;
}

type DepartmentScope =
  | { scoped: false }
  | { scoped: true; departmentIds: string[] };

/**
 * Le droit le plus large l'emporte : un Super Admin porte le rôle SUPER_ADMIN dans **chaque**
 * église, même s'il n'y a aucun rôle, ou seulement un rôle au périmètre restreint (Ministre,
 * Responsable). Sans cette entrée, une église sans ligne `SUPER_ADMIN` en base manquait à son
 * sélecteur, et les écrans qui calculent leurs boutons depuis `churchRoles` le bornaient à son
 * autre rôle. Ajoutée en fin de liste : l'église par défaut reste celle de ses rôles réels.
 */
async function addVirtualSuperAdminRoles(sessionRoles: Session["user"]["churchRoles"]) {
  const covered = sessionRoles.filter((cr) => cr.role === "SUPER_ADMIN").map((cr) => cr.churchId);
  const churches = await prisma.church.findMany({
    where: { id: { notIn: covered } },
    select: { id: true, name: true, slug: true },
    orderBy: { name: "asc" },
  });
  for (const church of churches) {
    sessionRoles.push({
      id: `virtual-super-admin-${church.id}`,
      churchId: church.id,
      role: "SUPER_ADMIN",
      ministryId: null,
      church,
      departments: [],
      virtual: true,
    });
  }
}

const GLOBAL_ROLES: ReadonlySet<Role> = new Set<Role>(["SUPER_ADMIN", "ADMIN", "SECRETARY"]);

export type DiscipleshipScope =
  | { scoped: false }
  | { scoped: true; memberId: string | null };

/**
 * Retourne la portée discipolat de l'utilisateur connecté pour une église donnée.
 * - SUPER_ADMIN / ADMIN / SECRETARY → non scoped : vue complète de l'église
 * - Tous les autres rôles (DISCIPLE_MAKER, MINISTER, DEPARTMENT_HEAD…) → scoped : ne voit que ses propres disciples
 */
export async function getDiscipleshipScope(
  session: Session,
  churchId: string
): Promise<DiscipleshipScope> {
  if (session.user.isSuperAdmin) return { scoped: false };

  const hasGlobalRole = session.user.churchRoles.some(
    (r) => r.churchId === churchId && GLOBAL_ROLES.has(r.role as Role)
  );
  if (hasGlobalRole) return { scoped: false };

  // Un profil pastoral dans cette église a une vue globale (lecture seule)
  if ((session.user.pastoralChurchIds ?? []).includes(churchId)) return { scoped: false };

  // DISCIPLE_MAKER : résoudre le membre lié au compte
  const link = await prisma.memberUserLink.findUnique({
    where: { userId_churchId: { userId: session.user.id, churchId } },
    select: { memberId: true },
  });
  return { scoped: true, memberId: link?.memberId ?? null };
}

export function getUserDepartmentScope(session: Session, churchId: string): DepartmentScope {
  if (session.user.isSuperAdmin) return { scoped: false };

  const hasGlobalRole = session.user.churchRoles.some(
    (r) => r.churchId === churchId && GLOBAL_ROLES.has(r.role)
  );

  if (hasGlobalRole) {
    return { scoped: false };
  }

  // Le rôle STAR ne contribue jamais au périmètre de responsabilité : son champ
  // `departments` est peuplé (callback `session`, `starDeptMap`) avec le département
  // d'APPARTENANCE de la fiche liée — pour l'affichage (« Mon planning »), pas pour
  // la responsabilité. Sans cette exclusion, un compte STAR de son propre département
  // qui devient aussi Responsable d'un AUTRE département hériterait à tort de la
  // responsabilité de son département d'appartenance (fusion interdite par ADR-0013).
  const departmentIds = Array.from(
    new Set(
      session.user.churchRoles
        .filter((r) => r.churchId === churchId && r.role !== "STAR")
        .flatMap((r) => r.departments.map((d) => d.department.id))
    )
  );

  return { scoped: true, departmentIds };
}

/**
 * Jette FORBIDDEN si le département visé n'est pas dans le périmètre de l'appelant.
 * Un périmètre restreint et VIDE (aucun `user_departments`, cas du STAR) refuse tout —
 * c'est ce qui applique la restriction totale du STAR sans code spécifique à ce rôle
 * (spec 031).
 */
export function requireDepartmentAccess(
  session: Session,
  churchId: string,
  departmentId: string
): void {
  const scope = getUserDepartmentScope(session, churchId);
  if (scope.scoped && !scope.departmentIds.includes(departmentId)) {
    throw forbiddenError();
  }
}

type MinistryScope =
  | { scoped: false }
  | { scoped: true; ministryIds: string[] };

/**
 * Retourne la portée ministère de l'utilisateur connecté pour une église donnée.
 * - SUPER_ADMIN / ADMIN / SECRETARY → non scoped : vue complète de l'église
 * - MINISTER → scoped sur le ou les ministères qui lui sont assignés dans cette église
 * - Tous les autres rôles → scoped, ministryIds vide (aucune gestion des accès)
 * Un MINISTER sans ministère assigné obtient une liste vide : il ne gère personne, le
 * doute tranche toujours en faveur de la restriction (spec 031).
 */
export function getUserMinistryScope(session: Session, churchId: string): MinistryScope {
  if (session.user.isSuperAdmin) return { scoped: false };

  const hasGlobalRole = session.user.churchRoles.some(
    (r) => r.churchId === churchId && GLOBAL_ROLES.has(r.role)
  );
  if (hasGlobalRole) return { scoped: false };

  const ministryIds = Array.from(
    new Set(
      session.user.churchRoles
        .filter((r) => r.churchId === churchId && r.ministryId)
        .map((r) => r.ministryId as string)
    )
  );

  return { scoped: true, ministryIds };
}

/**
 * Vérifie qu'un utilisateur possède une permission donnée **dans une église précise**.
 * Le churchId est obligatoire — voir requireCurrentChurchPermission pour le résoudre
 * depuis le contexte courant.
 */
// Permissions accordées aux utilisateurs ayant un profil pastoral dans une église
// (lire mais pas écrire)
const PASTORAL_READ_PERMISSIONS = new Set([
  "events:view",
  "discipleship:view",
  "planning:view",
  "members:view", // accès en lecture aux membres + section "Mes demandes"
  "accounting:stats",
]);

/** Liste figée (test) : un ajout élargirait en silence tous les appelants de `requireChurchPermission`. */
export const PASTORAL_READ_PERMISSION_LIST: readonly string[] = [...PASTORAL_READ_PERMISSIONS];

/**
 * Lecture pastorale étendue (spec 092, exception 3) : un profil pastoral dans **cette** église
 * ouvre en lecture seule les comptes rendus et le détail des demandes comptables de toute
 * l'église. Ce n'est pas une permission : le helper est appelé nommément, et seulement, par ces
 * chemins de lecture — jamais par une écriture, un export ni un téléchargement de pièce, et
 * jamais par l'assistant ou le serveur MCP (leur `viewer` ne lit que `rolePermissions`).
 * `churchId` est celui de l'objet lu, jamais le contexte affiché.
 */
export function hasPastoralRead(session: Session, churchId: string): boolean {
  return (session.user.pastoralChurchIds ?? []).includes(churchId);
}

export async function requireChurchPermission(
  permission: string,
  churchId: string
) {
  const session = await requireAuth();

  if (session.user.isSuperAdmin) return session;

  const roles = session.user.churchRoles.filter(
    (r) => r.churchId === churchId
  );

  // Un profil pastoral dans cette église accorde ses permissions de lecture, qu'il s'ajoute ou
  // non à un rôle classique : un berger également STAR ne doit pas en avoir moins qu'un berger
  // sans rôle (la navigation les lui propose dans les deux vues).
  if (
    PASTORAL_READ_PERMISSIONS.has(permission) &&
    (session.user.pastoralChurchIds ?? []).includes(churchId)
  ) {
    return session;
  }

  if (roles.length === 0) throw forbiddenError();

  const { rolePermissions } = await import("./registry");
  const userPermissions = new Set(
    roles.flatMap((r) => rolePermissions[r.role] ?? [])
  );

  if (!userPermissions.has(permission)) {
    throw forbiddenError();
  }

  return session;
}

/**
 * Variante booléenne de `requireChurchPermission`, pour adapter une page ou une action à ce
 * que l'appelant peut faire en plus (ex. un champ réservé). Ne tient pas compte des droits de
 * lecture d'un profil pastoral.
 */
export async function hasChurchPermission(session: Session, permission: string, churchId: string): Promise<boolean> {
  if (session.user.isSuperAdmin) return true;
  const { rolePermissions } = await import("./registry");
  return session.user.churchRoles.some(
    (r) => r.churchId === churchId && (rolePermissions[r.role] ?? []).includes(permission)
  );
}

/**
 * Vérifie que l'utilisateur a au moins un rôle dans l'église donnée (sans vérifier de permission précise).
 */
export async function requireChurchAccess(churchId: string) {
  const session = await requireAuth();

  if (session.user.isSuperAdmin) return session;

  const hasRoleAccess = session.user.churchRoles.some(
    (r) => r.churchId === churchId
  );
  // Un profil pastoral donne aussi accès à la zone admin (les pages individuelles
  // restent protégées par requireChurchPermission)
  const hasPastoralAccess = (session.user.pastoralChurchIds ?? []).includes(churchId);

  if (!hasRoleAccess && !hasPastoralAccess) {
    throw forbiddenError();
  }

  return session;
}

type ChurchResourceType =
  | "event" | "department" | "member" | "request" | "memberLinkRequest" | "announcement" | "ministry"
  | "mediaEvent" | "mediaProject" | "appointmentRequest" | "agendaEntry" | "pastoralProfile" | "teamEvent"
  | "serviceWithdrawal" | "servingApplication" | "servingAssignment";

const byId = (id: string) => ({ where: { id }, select: { churchId: true } }) as const;

/**
 * Pour chaque type de ressource : lecture de son église (`undefined` si la ressource n'existe
 * pas) et message 404. Le membre est traité à part : son église est celle de son département
 * principal.
 */
const CHURCH_RESOLVERS: Record<
  Exclude<ChurchResourceType, "member">,
  { notFound: string; load: (id: string) => Promise<string | undefined> }
> = {
  event: { notFound: "Événement introuvable", load: async (id) => (await prisma.event.findUnique(byId(id)))?.churchId },
  department: {
    notFound: "Département introuvable",
    load: async (id) =>
      (await prisma.department.findUnique({ where: { id }, include: { ministry: { select: { churchId: true } } } }))
        ?.ministry.churchId,
  },
  request: { notFound: "Demande introuvable", load: async (id) => (await prisma.request.findUnique(byId(id)))?.churchId },
  memberLinkRequest: {
    notFound: "Demande de liaison introuvable",
    load: async (id) => (await prisma.memberLinkRequest.findUnique(byId(id)))?.churchId,
  },
  announcement: { notFound: "Annonce introuvable", load: async (id) => (await prisma.announcement.findUnique(byId(id)))?.churchId },
  ministry: { notFound: "Ministère introuvable", load: async (id) => (await prisma.ministry.findUnique(byId(id)))?.churchId },
  mediaEvent: { notFound: "Événement média introuvable", load: async (id) => (await prisma.mediaEvent.findUnique(byId(id)))?.churchId },
  mediaProject: { notFound: "Projet média introuvable", load: async (id) => (await prisma.mediaProject.findUnique(byId(id)))?.churchId },
  appointmentRequest: {
    notFound: "Demande de RDV introuvable",
    load: async (id) => (await prisma.appointmentRequest.findUnique(byId(id)))?.churchId,
  },
  agendaEntry: { notFound: "Entrée agenda introuvable", load: async (id) => (await prisma.agendaEntry.findUnique(byId(id)))?.churchId },
  pastoralProfile: {
    notFound: "Profil pastoral introuvable",
    load: async (id) => (await prisma.pastoralProfile.findUnique(byId(id)))?.churchId,
  },
  teamEvent: { notFound: "Événement d'équipe introuvable", load: async (id) => (await prisma.teamEvent.findUnique(byId(id)))?.churchId },
  serviceWithdrawal: {
    notFound: "Désistement introuvable",
    load: async (id) => (await prisma.serviceWithdrawal.findUnique(byId(id)))?.churchId,
  },
  servingApplication: {
    notFound: "Candidature introuvable",
    load: async (id) => (await prisma.servingApplication.findUnique(byId(id)))?.churchId,
  },
  servingAssignment: {
    notFound: "Affectation introuvable",
    load: async (id) =>
      (await prisma.servingAssignment.findUnique({ where: { id }, select: { application: { select: { churchId: true } } } }))
        ?.application.churchId,
  },
};

/**
 * Résout le churchId d'une ressource à partir de son type et de son identifiant.
 * Lève une ApiError 404 si la ressource n'existe pas.
 */
export async function resolveChurchId(resourceType: ChurchResourceType, resourceId: string): Promise<string> {
  const { ApiError } = await import("./api-utils");

  if (resourceType === "member") {
    const member = await prisma.member.findUnique({
      where: { id: resourceId },
      include: {
        departments: {
          where: { isPrimary: true },
          include: { department: { include: { ministry: { select: { churchId: true } } } } },
        },
      },
    });
    if (!member) throw new ApiError(404, "Membre introuvable");
    const primary = member.departments[0];
    if (!primary) throw new ApiError(404, "Membre sans département principal");
    return primary.department.ministry.churchId;
  }

  const { notFound, load } = CHURCH_RESOLVERS[resourceType];
  const churchId = await load(resourceId);
  if (!churchId) throw new ApiError(404, notFound);
  return churchId;
}

// ── Media access helpers ──────────────────────────────────────────────────────

/**
 * Activité média séparable par équipe (spec 049) : gestion des photos d'événements, ou
 * gestion des visuels (et de leurs demandes). Un même département peut porter les deux
 * fonctions, ou une seule — voir `isMediaTeamMember`.
 */
export type MediaDomain = "PHOTOS" | "VISUELS";

/**
 * Vérifie si l'utilisateur est membre de l'équipe qui gère une activité média donnée dans
 * l'église (spec 049). `VISUELS` reste porté par la fonction `PRODUCTION_MEDIA`. `PHOTOS` est
 * porté par la fonction dédiée `PHOTOS` si au moins un département de l'église la porte ;
 * sinon repli sur `PRODUCTION_MEDIA`, pour qu'aucune église n'perde la gestion de ses photos
 * tant qu'elle n'a pas explicitement séparé les deux équipes.
 */
export async function isMediaTeamMember(
  session: Session,
  churchId: string,
  domain: MediaDomain
): Promise<boolean> {
  const userDeptIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .flatMap((r) => r.departments.map((d) => d.department.id));
  if (userDeptIds.length === 0) return false;

  if (domain === "VISUELS") {
    const deptIds = await getFunctionDepartmentIds(churchId, DEPT_FN.PRODUCTION_MEDIA);
    return deptIds.some((id) => userDeptIds.includes(id));
  }

  const photoDeptIds = await getFunctionDepartmentIds(churchId, DEPT_FN.PHOTOS);
  if (photoDeptIds.length > 0) {
    return photoDeptIds.some((id) => userDeptIds.includes(id));
  }
  const fallbackDeptIds = await getFunctionDepartmentIds(churchId, DEPT_FN.PRODUCTION_MEDIA);
  return fallbackDeptIds.some((id) => userDeptIds.includes(id));
}

/**
 * Vérifie si l'utilisateur est membre d'un département COMMUNICATION dans l'église donnée.
 * Droits limités : vue uniquement (pas d'upload ni de gestion).
 */
export async function isCommunicationMember(session: Session, churchId: string): Promise<boolean> {
  const userDeptIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId)
    .flatMap((r) => r.departments.map((d) => d.department.id));
  if (userDeptIds.length === 0) return false;
  const count = await prisma.department.count({
    where: { function: "COMMUNICATION", ministry: { churchId }, id: { in: userDeptIds } },
  });
  return count > 0;
}

/**
 * Socle des gardes média, en prédicat à session (spec 095) : Super Admin, ou rôle dans
 * l'église portant `permission`, ou appartenance d'équipe vérifiée par `isTeamMember`
 * (évaluée seulement à défaut de permission). Sert aussi à une session reconstruite hors
 * navigateur (assistant IA, ticket d'import — ADR-0035).
 */
export async function canMediaGate(
  session: Session,
  churchId: string,
  permission: string,
  isTeamMember: (session: Session) => Promise<boolean>
): Promise<boolean> {
  if (session.user.isSuperAdmin) return true;

  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) return false;

  const { rolePermissions } = await import("./registry");
  const userPerms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));

  return userPerms.has(permission) || (await isTeamMember(session));
}

async function requireMediaGate(
  churchId: string,
  permission: string,
  isTeamMember: (session: Session) => Promise<boolean>
) {
  const session = await requireAuth();
  if (await canMediaGate(session, churchId, permission, isTeamMember)) return session;
  throw forbiddenError();
}

/** Lecture des ressources média d'une activité : `media:view`, équipe de l'activité ou Communication. */
export function canMediaView(session: Session, churchId: string, domain: MediaDomain): Promise<boolean> {
  return canMediaGate(session, churchId, "media:view", async (s) =>
    (await isMediaTeamMember(s, churchId, domain)) || isCommunicationMember(s, churchId)
  );
}

/** Envoi et création de ressources média : `media:upload`, équipe de l'activité ou Communication. */
export function canMediaUpload(session: Session, churchId: string, domain: MediaDomain): Promise<boolean> {
  return canMediaGate(session, churchId, "media:upload", async (s) =>
    (await isMediaTeamMember(s, churchId, domain)) || isCommunicationMember(s, churchId)
  );
}

/** Validation et rejet : `media:review` ou équipe de l'activité (pas la Communication). */
export function canMediaReview(session: Session, churchId: string, domain: MediaDomain): Promise<boolean> {
  return canMediaGate(session, churchId, "media:review", (s) => isMediaTeamMember(s, churchId, domain));
}

/**
 * Autorise l'accès en lecture aux ressources média d'une activité (Photos ou Visuels, spec 049).
 * Passe si : permission `media:view` (ADMIN, SECRETARY…)
 *         OU membre de l'équipe de cette activité (droits complets)
 *         OU membre COMMUNICATION (vue uniquement, les deux activités).
 */
export async function requireMediaAccess(churchId: string, domain: MediaDomain) {
  const session = await requireAuth();
  if (await canMediaView(session, churchId, domain)) return session;
  throw forbiddenError();
}

/**
 * Autorise l'upload et la création de ressources média d'une activité (spec 049).
 * Passe si : permission `media:upload` (ADMIN, SECRETARY…)
 *         OU membre de l'équipe de cette activité
 *         OU membre COMMUNICATION.
 */
export async function requireMediaUploadAccess(churchId: string, domain: MediaDomain) {
  const session = await requireAuth();
  if (await canMediaUpload(session, churchId, domain)) return session;
  throw forbiddenError();
}

/**
 * Autorise la gestion des ressources média d'une activité (liens de partage, tokens sensibles…).
 * Passe si : permission `media:manage` (ADMIN…) OU membre de l'équipe de cette activité.
 * La team Communication n'a pas ce droit.
 */
export async function requireMediaManageAccess(churchId: string, domain: MediaDomain) {
  return requireMediaGate(churchId, "media:manage", (session) => isMediaTeamMember(session, churchId, domain));
}

/**
 * Passe si : permission `media:review` (ADMIN…) OU membre de l'équipe de cette activité.
 * La team Communication n'a pas ce droit.
 */
export async function requireMediaReviewAccess(churchId: string, domain: MediaDomain) {
  const session = await requireAuth();
  if (await canMediaReview(session, churchId, domain)) return session;
  throw forbiddenError();
}

/**
 * Autorise la gestion des collections média (liens de partage de sélections).
 * Passe si : permission `media:manage` (ADMIN…) OU membre PRODUCTION_MEDIA OU membre COMMUNICATION.
 *
 * Distinct de `requireMediaManageAccess` (spec 043) : ce dernier protège aussi la
 * suppression/le partage des projets, événements médias et fichiers, que la Communication ne
 * doit pas obtenir — seules les collections lui sont ouvertes, sur demande explicite.
 */
export async function requireMediaCollectionAccess(churchId: string) {
  return requireMediaGate(
    churchId,
    "media:manage",
    async (session) =>
      (await isMediaTeamMember(session, churchId, "PHOTOS")) ||
      (await isMediaTeamMember(session, churchId, "VISUELS")) ||
      isCommunicationMember(session, churchId)
  );
}

/**
 * Périmètre de partage d'un utilisateur (spec 049) : quelles activités (photos, visuels) il
 * peut inclure dans un lien de partage multi-sources. `media:manage` et la Communication
 * couvrent les deux ; une équipe spécialisée ne couvre que la sienne.
 */
export async function getMediaShareScope(
  session: Session,
  churchId: string
): Promise<{ photos: boolean; visuels: boolean; managePhotos: boolean; manageVisuels: boolean }> {
  if (session.user.isSuperAdmin) return { photos: true, visuels: true, managePhotos: true, manageVisuels: true };

  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  const { rolePermissions } = await import("./registry");
  const userPerms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));

  if (userPerms.has("media:manage")) {
    return { photos: true, visuels: true, managePhotos: true, manageVisuels: true };
  }

  // Gestion d'une activité = son équipe ; la Communication voit les partages des deux sans
  // gérer ni l'une ni l'autre (pas de droit de revue : les liens de validation lui sont masqués).
  const [managePhotos, manageVisuels, communication] = await Promise.all([
    isMediaTeamMember(session, churchId, "PHOTOS"),
    isMediaTeamMember(session, churchId, "VISUELS"),
    isCommunicationMember(session, churchId),
  ]);
  return {
    photos: communication || managePhotos,
    visuels: communication || manageVisuels,
    managePhotos,
    manageVisuels,
  };
}

/** Fonctions des départements qui portent la galerie médias (spec 080). */
const MEDIA_GALLERY_FUNCTIONS = [DEPT_FN.PHOTOS, DEPT_FN.PRODUCTION_MEDIA, DEPT_FN.COMMUNICATION];

/**
 * Vrai si l'utilisateur est Ministre d'un ministère qui porte un département Photos,
 * Production Média ou Communication dans cette église (« Ministre de la communication »,
 * spec 080) — il y en a autant que de ministères concernés.
 */
export async function isMediaMinister(session: Session, churchId: string): Promise<boolean> {
  const ministryIds = session.user.churchRoles
    .filter((r) => r.churchId === churchId && r.role === "MINISTER" && r.ministryId)
    .map((r) => r.ministryId as string);
  if (ministryIds.length === 0) return false;
  const count = await prisma.department.count({
    where: { function: { in: MEDIA_GALLERY_FUNCTIONS }, ministryId: { in: ministryIds }, ministry: { churchId } },
  });
  return count > 0;
}

/** Accès nominatif à la galerie, valide (sans date de fin ou date future), dans cette église. */
export async function hasValidGalleryGrant(userId: string, churchId: string): Promise<boolean> {
  const grant = await prisma.mediaGalleryGrant.findUnique({
    where: { churchId_userId: { churchId, userId } },
    select: { expiresAt: true },
  });
  return !!grant && (grant.expiresAt === null || grant.expiresAt > new Date());
}

/**
 * Niveau d'accès à la galerie médias (spec 080), en prédicat à session : `"full"` pour
 * Super Admin, `media:view`, équipes Photos / Production Média / Communication et Ministre de
 * ces équipes ; `"grant"` pour le seul accès nominatif valide ; `null` sinon. Sans rôle dans
 * l'église, aucun accès — pas même nominatif (compte sorti de l'église).
 */
async function mediaGalleryLevel(session: Session, churchId: string): Promise<"full" | "grant" | null> {
  if (session.user.isSuperAdmin) return "full";
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.length === 0) return null;
  const { rolePermissions } = await import("./registry");
  const userPerms = new Set(roles.flatMap((r) => rolePermissions[r.role] ?? []));
  if (userPerms.has("media:view")) return "full";
  const team =
    (await isMediaTeamMember(session, churchId, "PHOTOS")) ||
    (await isMediaTeamMember(session, churchId, "VISUELS")) ||
    (await isCommunicationMember(session, churchId)) ||
    (await isMediaMinister(session, churchId));
  if (team) return "full";
  if (await hasValidGalleryGrant(session.user.id, churchId)) return "grant";
  return null;
}

/**
 * Accès à la galerie médias, à session (spec 096) : même règle que `requireMediaGalleryAccess`.
 * Sert à une session reconstruite hors navigateur (assistant IA, ticket d'export — ADR-0035).
 */
export async function canMediaGallery(session: Session, churchId: string): Promise<boolean> {
  return (await mediaGalleryLevel(session, churchId)) !== null;
}

/**
 * Accès à la galerie médias (spec 080) : `media:view`, équipes Photos / Production Média /
 * Communication, Ministre de ces équipes, ou accès nominatif valide. `grantOnly` est vrai
 * quand seul l'accès nominatif s'applique : lecture et téléchargement, jamais de partage.
 */
export async function requireMediaGalleryAccess(churchId: string): Promise<{ session: Session; grantOnly: boolean }> {
  const session = await requireAuth();
  const level = await mediaGalleryLevel(session, churchId);
  if (!level) throw forbiddenError();
  return { session, grantOnly: level === "grant" };
}

/**
 * Gérer les accès nominatifs à la galerie (spec 080) : Super Admin, Admin de l'église, ou
 * Ministre d'un ministère qui porte une équipe média.
 */
export async function requireMediaGalleryGrantAccess(churchId: string): Promise<Session> {
  const session = await requireAuth();
  if (session.user.isSuperAdmin) return session;
  const roles = session.user.churchRoles.filter((r) => r.churchId === churchId);
  if (roles.some((r) => r.role === "ADMIN")) return session;
  if (await isMediaMinister(session, churchId)) return session;
  throw forbiddenError();
}

// Contexte d'AFFICHAGE, jamais une autorisation : la valeur peut provenir d'un cookie
// posé par le client. Elle ne fait que sélectionner, parmi les églises où la session a
// un rattachement (rôle ou supervision pastorale), laquelle regarder — elle ne confère
// aucun droit par elle-même. Toute décision d'autorisation doit vérifier la permission
// DANS l'église ainsi désignée (cf. requireCurrentChurchPermission), jamais s'y fier seule.
export async function getCurrentChurchId(
  session: Session
): Promise<string | undefined> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const preferred = cookieStore.get("current-church")?.value;
  const pastoralChurchIds = session.user.pastoralChurchIds ?? [];

  if (preferred) {
    const hasRoleAccess = session.user.churchRoles.some((r) => r.churchId === preferred);
    if (hasRoleAccess) return preferred;
    // Accepter aussi une église pastorale/supervisée comme contexte courant
    if (pastoralChurchIds.includes(preferred)) return preferred;
  }

  return session.user.churchRoles[0]?.churchId ?? pastoralChurchIds[0];
}

/**
 * Vérifie une permission dans l'église courante (cf. getCurrentChurchId) et la retourne.
 * Remplaçant de l'ancien `requirePermission(permission)` sans église : résout le contexte
 * PUIS vérifie la permission dans ce contexte — jamais l'inverse — pour qu'un `churchId`
 * ne puisse être retourné sans que la permission y ait été vérifiée.
 */
export async function requireCurrentChurchPermission(permission: string) {
  const session = await requireAuth();
  const { ApiError } = await import("./api-utils");
  const churchId = await getCurrentChurchId(session);
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  await requireChurchPermission(permission, churchId);
  return { session, churchId };
}

/**
 * Réserve une action à l'administration de la plateforme (permissions globales telles que
 * `church:manage`) : jamais évaluée dans une église, toujours globale — le Super Admin
 * uniquement aujourd'hui, cf. `src/modules/core/index.ts`.
 */
export async function requireSuperAdmin() {
  const session = await requireAuth();
  if (!session.user.isSuperAdmin) {
    throw forbiddenError();
  }
  return session;
}

/**
 * Permissions volontairement transverses, non rattachées à une église : les modèles
 * concernés (module emploi) n'ont pas de `churchId` par conception. Liste blanche
 * explicite pour que toute portée globale reste énumérable et justifiée en revue —
 * ne pas y ajouter une permission qui devrait être vérifiée par église.
 */
const PLATFORM_PERMISSIONS = new Set([
  "jobs:seek",
  "jobs:post",
  "jobs:freelance",
]);

export async function requirePlatformPermission(permission: string) {
  if (!PLATFORM_PERMISSIONS.has(permission)) {
    throw new Error(
      `Permission "${permission}" non déclarée comme transverse — vérifier par église via requireCurrentChurchPermission.`
    );
  }
  const session = await requireAuth();

  if (session.user.isSuperAdmin) return session;

  const { rolePermissions } = await import("./registry");
  const userPermissions = new Set(
    session.user.churchRoles.flatMap((r) => rolePermissions[r.role] ?? [])
  );
  if (!userPermissions.has(permission)) {
    throw forbiddenError();
  }

  return session;
}
