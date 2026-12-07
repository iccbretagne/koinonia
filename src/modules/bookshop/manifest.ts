import { defineModule } from "@/core/module-registry";

/**
 * Module bookshop — librairie de l'église (spec 097, réintégration d'eLib).
 *
 * Lot 0 (socle) : permissions, fonction de département LIBRAIRIE, entrée « Librairie » de
 * l'espace Ressources et écrans d'attente. Les lots suivants ajoutent catalogue, stock, caisse,
 * trésorerie, réservations, vitrine publique et commandes entre églises.
 *
 * Accès : permissions `bookshop:*` ou appartenance à un département de fonction LIBRAIRIE
 * (ADR-0014), résolus par `getBookshopAccess` (`./auth`). Le Ministre du ministère qui porte ce
 * département n'y gagne rien d'office. Désactivable par `ENABLED_MODULES`.
 */
export const bookshopModule = defineModule({
  name: "bookshop",
  version: "0.7.0",
  dependsOn: ["core", "planning"],

  routes: {
    authenticated: [{ path: "/ressources/librairie" }],
    api: [{ path: "/api/bookshop" }],
    // Vitrine publique (lot 5) : page sans connexion, réservation et couvertures.
    // Lien de démarrage de la caisse (lot 8f, ADR-0037) : utile seulement sur un poste enregistré.
    public: [{ path: "/librairie" }, { path: "/api/bookshop/public" }, { path: "/caisse" }],
  },

  permissions: {
    // Consulter catalogue, stock, ventes et statistiques
    "bookshop:view": ["SUPER_ADMIN", "ADMIN", "SECRETARY", "ACCOUNTANT"],
    // Tenir la caisse, prendre une réservation
    "bookshop:sell": ["SUPER_ADMIN", "ADMIN"],
    // Catalogue, réceptions, ajustements, origines, validation, relecture, partages, commandes reçues
    "bookshop:manage": ["SUPER_ADMIN", "ADMIN"],
    // Reversements, mouvements de caisse, règlements des églises
    "bookshop:treasury": ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"],
    // Commander auprès d'une église fournisseur
    "bookshop:order": ["SUPER_ADMIN", "ADMIN", "SECRETARY"],
  },

  notificationDomains: [
    {
      key: "bookshop",
      label: "Librairie",
      description: "Réservations reçues depuis la vitrine publique de la librairie.",
      defaultEmail: true,
      visibleWith: ["bookshop:sell", "bookshop:manage"],
    },
  ],
});
