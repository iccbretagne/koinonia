import type { Session } from "next-auth";
import { loadNavigationInputOnce } from "@/lib/navigation-input";
import { isUxV2 } from "@/lib/ux-v2/server";
import TeamSwitcher from "@/components/v2/TeamSwitcher";

/** Interface 2.0 (spec 108) : « Moi » et ses équipes, tirées de la navigation déjà autorisée. */
export default async function MySwitcher({ session, churchId, currentId = null }: { readonly session: Session; readonly churchId: string; readonly currentId?: string | null }) {
  if (!(await isUxV2())) return null;
  const { nav } = await loadNavigationInputOnce(session, churchId, (session.user.pastoralChurchIds ?? []).includes(churchId));
  return (
    <TeamSwitcher
      teams={nav.hasPlanningAccess ? nav.departments.map(({ id, name, ministryName }) => ({ id, name, ministryName })) : []}
      currentId={currentId}
      showMe
    />
  );
}
