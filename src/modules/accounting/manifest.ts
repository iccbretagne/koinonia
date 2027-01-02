import { defineModule } from "@/core/module-registry";

export const accountingModule = defineModule({
  name: "accounting",
  version: "1.0.0",
  dependsOn: ["core", "planning"],

  routes: {
    authenticated: [{ path: "/finances/demandes" }, { path: "/finances/statistiques" }],
    api: [{ path: "/api/accounting" }],
  },

  permissions: {
    // Soumettre une demande (resp. et co-resp. de département, admins)
    "accounting:submit":  ["SUPER_ADMIN", "ADMIN", "MINISTER", "DEPARTMENT_HEAD"],
    // Consulter les demandes (compta = global, dept_head = son département)
    "accounting:view":    ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "MINISTER", "DEPARTMENT_HEAD"],
    // Traiter les demandes (changer statut, valider, rejeter, saisir paiements)
    "accounting:manage":  ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT"],
    // Consulter les statistiques financières (compta, admins, secrétaires)
    "accounting:stats":   ["SUPER_ADMIN", "ADMIN", "ACCOUNTANT", "SECRETARY"],
  },

  // Domaine de notification (spec 053) : envoie déjà des emails (paiement remis, changement de
  // statut) — activé par défaut.
  notificationDomains: [
    {
      key: "accounting",
      label: "Comptabilité",
      description: "Nouvelle demande, changement de statut, paiement.",
      defaultEmail: true,
      visibleWith: ["accounting:submit", "accounting:view", "accounting:manage"],
    },
  ],

  // Ce qu'une église peut confier à une autre (spec 106) : jamais la soumission d'une demande.
  delegableCapabilities: [
    {
      key: "accounting.read",
      group: "Demandes comptables",
      label: "Consulter les demandes et les statistiques",
      description: "Voir toutes les demandes de l'église, leurs paiements et les statistiques, sans rien modifier.",
      level: "read",
      requires: "accounting:manage",
    },
    {
      key: "accounting.manage",
      group: "Demandes comptables",
      label: "Traiter les demandes",
      description: "Valider, rejeter, planifier et remettre les paiements, suivre les justificatifs et ouvrir les pièces.",
      level: "partial",
      requires: "accounting:manage",
      implies: ["accounting.read"],
    },
  ],
});
