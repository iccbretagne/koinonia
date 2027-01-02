import type { Session } from "next-auth";
import { prisma } from "@/lib/prisma";
import { rolesByPriority } from "@/lib/roles";
import { effectiveHomeLayout, parseHomeLayout, type HomeLayout } from "@/lib/ux-v2/home-layout";

/** Disposition de l'Accueil 2.0 : l'ajustement de la personne, à défaut le modèle de ses rôles. */
export async function loadHomeLayout(session: Session, churchId: string): Promise<HomeLayout> {
  const roles = rolesByPriority(session.user.churchRoles, churchId, session.user.isSuperAdmin);
  // Un réglage illisible ne doit jamais empêcher l'Accueil de s'afficher.
  const rows = await prisma.homeLayoutSetting
    .findMany({ where: { churchId, OR: [{ userId: session.user.id }, { role: { in: roles } }] }, select: { userId: true, role: true, layout: true } })
    .catch(() => []);
  const own = rows.find((r) => r.userId === session.user.id);
  const models = roles.map((role) => parseHomeLayout(rows.find((r) => r.role === role)?.layout));
  return effectiveHomeLayout(models, own ? parseHomeLayout(own.layout) : null);
}
