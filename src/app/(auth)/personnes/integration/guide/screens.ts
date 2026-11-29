import { paths } from "@/lib/paths";
import type { ScreenTarget } from "@/lib/site-engine/site-schemas";

/** Écrans désignables par le guide. Le lien ne donne aucun droit : chaque écran garde sa garde. */
const SCREEN_HREF: Record<ScreenTarget, string> = {
  dossiers: paths.integration.requests(),
  bergers: paths.integration.leaders(),
  parcours: paths.integration.parcours(),
  statistiques: paths.integration.stats(),
  parametres: paths.integration.parametres(),
  portail: paths.portail(),
  calendrier: paths.events(),
  "mes-demandes": paths.requests(),
  "mon-planning": paths.planning(),
  aide: paths.guide(),
};

export const guideScreenHref = (screen: ScreenTarget) => SCREEN_HREF[screen];

export const guideAssetUrl = (id: string, width?: number) => `/api/integration/guide/assets/${id}${width ? `?w=${width}` : ""}`;
