import type { Role } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import type { HomeLayout } from "@/lib/ux-v2/home-layout";

/** Modèle d'Accueil d'un rôle dans une église (église vérifiée par l'appelant). */
export function saveRoleHomeLayout(churchId: string, role: Role, layout: HomeLayout) {
  return prisma.homeLayoutSetting.upsert({
    where: { churchId_role: { churchId, role } },
    create: { churchId, role, layout: { ...layout } },
    update: { layout: { ...layout } },
  });
}

/** Ajustement personnel de l'Accueil. */
export function saveOwnHomeLayout(churchId: string, userId: string, layout: HomeLayout) {
  return prisma.homeLayoutSetting.upsert({
    where: { churchId_userId: { churchId, userId } },
    create: { churchId, userId, layout: { ...layout } },
    update: { layout: { ...layout } },
  });
}

/** Retour au modèle de ses rôles. */
export function resetOwnHomeLayout(churchId: string, userId: string) {
  return prisma.homeLayoutSetting.deleteMany({ where: { churchId, userId } });
}
