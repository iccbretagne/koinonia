import { cookies } from "next/headers";
import { UI_COOKIE, uxV2Active, uxV2Available } from "./flag";

/** Interface 2.0 pour la requête en cours (drapeau d'instance, puis choix de l'appareil). */
export async function isUxV2(): Promise<boolean> {
  if (!uxV2Available()) return false;
  return uxV2Active(true, (await cookies()).get(UI_COOKIE)?.value);
}
