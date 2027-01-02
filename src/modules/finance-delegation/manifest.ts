import { defineModule } from "@/core/module-registry";

/**
 * Module finance-delegation — pilotage financier délégué (spec 107, ADR-0040).
 *
 * Périmètre :
 *   - Une église confie tout ou partie de ses comptes à une autre : code à usage unique accepté
 *     par l'église qui pilote, ou mise en place directe par le Super Admin
 *   - Personnes nommées, ou toute l'équipe compta de l'église qui pilote
 *   - Droits choisis dans une liste fermée, déclarée par chaque module (`delegableCapabilities`)
 *   - Retrait à tout moment, par l'une ou l'autre église, avec effet immédiat
 *
 * Aucune permission propre : confier et piloter se règlent avec `church:settings` de l'église
 * concernée. N'importe aucun autre module ; les modules financiers interrogent
 * `@/lib/finance-access`. Désactivé (`ENABLED_MODULES`), chaque église redevient indépendante.
 */
export const financeDelegationModule = defineModule({
  name: "finance-delegation",
  version: "1.0.0",
  dependsOn: ["core"],

  routes: {
    authenticated: [{ path: "/finances/regional" }],
    api: [{ path: "/api/finance-delegations" }],
  },

  notificationDomains: [
    {
      key: "finance-delegation",
      label: "Pilotage financier",
      description: "Comptes confiés à une autre église : mise en place, changement, fin.",
      defaultEmail: true,
      visibleWith: ["church:settings", "accounting:manage"],
    },
  ],
});
