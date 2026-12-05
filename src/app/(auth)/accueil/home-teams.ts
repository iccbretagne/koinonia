import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { registry, rolePermissions } from "@/lib/registry";
import type { HomeTeams } from "@/lib/home-shortcuts";
import type { NavigationProps } from "@/lib/navigation-input";
import { paths } from "@/lib/paths";

/**
 * Équipes de la personne pour les raccourcis de l'Accueil (spec 093), calculées **une fois par
 * affichage** et seulement quand l'écran de l'équipe est déjà dans sa navigation : un prédicat
 * absent ne coûte aucune requête. Mêmes règles que `teamPredicates` de l'assistant
 * (`src/app/api/assistant/_viewer.ts`) : fonctions des départements rattachés au compte dans
 * l'église courante. Aucun droit n'en dépend : l'écran garde sa propre garde.
 */

const TEAM_FUNCTIONS = ["CAPTATION_AUDIO", "PHOTOS", "PRODUCTION_MEDIA", "VIE_DES_STAR", "INTEGRATION", "MSDP"] as const;

/** Fonctions des départements de la personne dans l'église (une requête, aucune sans département). */
async function departmentFunctions(session: Session, churchId: string): Promise<Set<string>> {
  const departmentIds = [
    ...new Set(
      session.user.churchRoles.filter((r) => r.churchId === churchId).flatMap((r) => r.departments.map((d) => d.department.id))
    ),
  ];
  if (departmentIds.length === 0) return new Set();
  const rows = await prisma.department.findMany({
    where: { id: { in: departmentIds }, ministry: { churchId }, function: { in: [...TEAM_FUNCTIONS] } },
    select: { function: true },
  });
  return new Set(rows.map((d) => d.function as string));
}

function churchPermissions(session: Session, churchId: string): Set<string> {
  return new Set(
    session.user.churchRoles.filter((r) => r.churchId === churchId).flatMap((r) => rolePermissions[r.role] ?? [])
  );
}

async function isShuttleTeamMember(session: Session, churchId: string): Promise<boolean> {
  const { getShuttleAccess } = await import("@/modules/shuttle");
  return (await getShuttleAccess(session, churchId)).member;
}

async function isBookshopTeamMember(session: Session, churchId: string): Promise<boolean> {
  const { getBookshopAccess } = await import("@/modules/bookshop/auth");
  return (await getBookshopAccess(session, churchId)).team;
}

async function isCampaignManager(session: Session, churchId: string, permissions: Set<string>): Promise<boolean> {
  if (session.user.isSuperAdmin || permissions.has("campaigns:manage")) return true;
  return (await prisma.campaignManager.count({ where: { userId: session.user.id, campaign: { churchId } } })) > 0;
}

/** Un échec de lecture retire seulement le raccourci de cette équipe. */
function safe(load: () => Promise<boolean>): Promise<boolean> {
  return load().catch(() => false);
}

export async function loadHomeTeams(session: Session, churchId: string, nav: NavigationProps): Promise<HomeTeams> {
  const permissions = churchPermissions(session, churchId);
  const hasMedia = nav.mediaLinks.some((l) => l.href === paths.media());
  const hasAudio = nav.mediaLinks.some((l) => l.href === paths.audio());
  const needsFunctions = hasMedia || hasAudio || (nav.servingLinks ?? []).length > 0 || (nav.integrationLinks ?? []).length > 0;

  const [functions, shuttle, campaignManager, bookshop] = await Promise.all([
    needsFunctions ? departmentFunctions(session, churchId).catch(() => new Set<string>()) : new Set<string>(),
    nav.hasShuttle && registry.has("shuttle") ? safe(() => isShuttleTeamMember(session, churchId)) : false,
    nav.hasCampaigns ? safe(() => isCampaignManager(session, churchId, permissions)) : false,
    nav.hasBookshop ? safe(() => isBookshopTeamMember(session, churchId)) : false,
  ]);

  return {
    shuttle,
    serving: functions.has("VIE_DES_STAR"),
    capture: functions.has("CAPTATION_AUDIO"),
    media: functions.has("PHOTOS") || functions.has("PRODUCTION_MEDIA"),
    integration: functions.has("INTEGRATION") || functions.has("MSDP"),
    // `isTicketingVisible` : `ticketing:manage` ou un rôle d'événement ; sans la permission, c'est le rôle.
    ticketingRole: nav.hasTicketing === true && !session.user.isSuperAdmin && !permissions.has("ticketing:manage"),
    campaignManager,
    bookshop,
  };
}
