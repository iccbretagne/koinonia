import { notFound } from "next/navigation";
import { getCurrentChurchId, hasChurchPermission, requireAuth } from "@/lib/auth";
import { Role } from "@/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { ROLE_LABELS } from "@/lib/roles";
import { buildSpaces } from "@/lib/navigation";
import { loadNavigationInputOnce } from "@/lib/navigation-input";
import { paths } from "@/lib/paths";
import { buildResponsibilities, RESPONSIBILITY_ORDER, RESPONSIBILITY_TITLES } from "@/lib/ux-v2/responsibilities";
import { mergeRoleLayouts, parseHomeLayout } from "@/lib/ux-v2/home-layout";
import { isUxV2 } from "@/lib/ux-v2/server";
import PageHeader from "@/components/ui/PageHeader";
import { loadHomeLayout } from "../home-layout-data";
import LayoutEditor from "./LayoutEditor";

/** Ajuster mon accueil (spec 108) : ses blocs, ou le modèle d'un rôle pour `church:settings`. */
export default async function AdjustHomePage({ searchParams }: Readonly<{ searchParams: Promise<{ role?: string }> }>) {
  if (!(await isUxV2())) notFound();
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  if (!churchId) notFound();
  const canModel = await hasChurchPermission(session, "church:settings", churchId);
  const { role: raw } = await searchParams;
  const role = canModel && raw && raw in Role ? (raw as Role) : null;

  let layout;
  let blocks: { key: (typeof RESPONSIBILITY_ORDER)[number]; title: string; content: string }[];
  if (role) {
    const row = await prisma.homeLayoutSetting.findUnique({ where: { churchId_role: { churchId, role } }, select: { layout: true } });
    layout = mergeRoleLayouts([parseHomeLayout(row?.layout)]);
    blocks = RESPONSIBILITY_ORDER.filter((k) => k !== "platform").map((key) => ({ key, title: RESPONSIBILITY_TITLES[key], content: "Affiché si la personne y a accès" }));
  } else {
    const { nav } = await loadNavigationInputOnce(session, churchId, (session.user.pastoralChurchIds ?? []).includes(churchId));
    layout = await loadHomeLayout(session, churchId);
    blocks = buildResponsibilities(buildSpaces({ ...nav, homeHref: paths.accueil(), isPastoral: false }), { hasAbsences: nav.hasAbsences === true }).map((g) => ({
      key: g.key,
      title: g.title,
      content: g.items.map((i) => i.label).join(", "),
    }));
  }

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6">
      <PageHeader
        title={role ? `Accueil · ${ROLE_LABELS[role]}` : "Ajuster mon accueil"}
        description={
          role
            ? "Le point de départ de ce rôle. Chacun peut ensuite ajuster le sien."
            : "Mettez en haut ce que vous utilisez le plus. Un bloc masqué reste dans le menu et la recherche."
        }
      />
      <LayoutEditor
        key={role ?? "self"}
        role={role}
        initialOrder={layout.order}
        initialHidden={layout.hidden}
        blocks={blocks}
        models={canModel ? (Object.keys(ROLE_LABELS) as Role[]).filter((r) => r !== "SUPER_ADMIN").map((r) => ({ value: r, label: ROLE_LABELS[r] })) : []}
      />
    </div>
  );
}
