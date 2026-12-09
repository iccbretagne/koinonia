import type { Session } from "next-auth";
import { registry } from "@/lib/registry";
import { getWelcomeAccess } from "@/modules/integration";

/**
 * Droit d'ouvrir une fiche de nouveau converti (spec 100) : `integration:manage`, `care:qualify`
 * ou équipe MSDP au sens du module care (responsables et adjoints) — ceux qui verront ensuite la
 * fiche et son suivi.
 */
export async function canIntakeConvert(session: Session, churchId: string): Promise<boolean> {
  if (!registry.has("care")) return false;
  const welcome = await getWelcomeAccess(session, churchId);
  if (welcome.manage) return true;
  const care = await import("@/modules/care");
  const access = await care.getCareAccess(session, churchId);
  return access.canQualify || (await care.isMsdpTeamMember(session, churchId));
}
