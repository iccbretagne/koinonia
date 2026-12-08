/**
 * Droits de lecture et d'action sur la fiche d'une personne (spec 100) : deux pistes,
 * Intégration (équipe d'accueil puis berger) et MSDP (référent), plus le parcours. Fonction pure,
 * calculée côté serveur une fois par affichage ; la page ne montre que ce qu'elle autorise et les
 * routes API revérifient chacune leur droit.
 */

export type IntegrationLevel =
  /** Équipe (Intégration ou MSDP), Admin, Secrétaire : lecture et actions. */
  | "full"
  /** Berger ou co-berger d'une famille : la demande affectée à l'une de ses familles. */
  | "berger"
  /** Référent MSDP hors équipe (profil pastoral) : lecture seule de la piste. */
  | "readonly"
  | "none";

export type MsdpLevel =
  /** Équipe MSDP, `care:view`, accompagnant en charge : tout, notes et historique compris. */
  | "detail"
  /** Berger à qui le référent a ouvert le suivi : étapes et formations, sans notes. */
  | "steps"
  /** Équipe d'intégration : pris en charge ou non, sans aucun détail. */
  | "status"
  /** Berger sans ouverture : existence du suivi et nom du référent. */
  | "referent"
  | "none";

export interface FicheRightsInput {
  /** Résultat de `requireIntegrationAccess` (null si refusé) ; `inScope` pour un berger. */
  integrationAccess: { scoped: false } | { scoped: true; inScope: boolean } | null;
  /** Membre de l'équipe Intégration (fonction INTEGRATION) ou `integration:manage`. */
  isIntegrationSide: boolean;
  /** Membre de l'équipe MSDP (fonction MSDP). */
  isMsdpTeam: boolean;
  /** `care:view` ou `care:qualify`. */
  careOverview: boolean;
  careQualify: boolean;
  /** Accompagnant en charge du suivi (compte ou profil pastoral lié). */
  isMsdpAssignee: boolean;
  followUp: { exists: boolean; sharedWithBerger: boolean };
  /** Droit de cocher les formations (pôle formation, MSDP, `integration:manage`). */
  trainingRole: boolean;
  /** Droit de démarrer un suivi MSDP (`canStartFollowUp` du module care). */
  canStartFollowUp: boolean;
}

export interface FicheRights {
  integration: IntegrationLevel;
  /** Piste Intégration repliée par défaut (lecteur côté MSDP, spec 100). */
  integrationCollapsed: boolean;
  msdp: MsdpLevel;
  /** Piste affichée en premier (onglet ouvert d'office sur téléphone). */
  primary: "integration" | "msdp";
  canStartMsdp: boolean;
  canShareWithBerger: boolean;
  /** `care:qualify` : affecter, réaffecter le référent. */
  canQualifyMsdp: boolean;
  canEditTraining: boolean;
}

export function ficheRights(input: FicheRightsInput): FicheRights | null {
  const access = input.integrationAccess;
  const msdpDetail = input.careOverview || input.isMsdpTeam || input.isMsdpAssignee;
  const bergerInScope = access?.scoped === true && access.inScope;

  let integration: IntegrationLevel = "none";
  if (access && !access.scoped) integration = "full";
  else if (bergerInScope) integration = "berger";
  else if (input.isMsdpAssignee) integration = "readonly";

  let msdp: MsdpLevel = "none";
  if (input.followUp.exists) {
    if (msdpDetail) msdp = "detail";
    else if (bergerInScope) msdp = input.followUp.sharedWithBerger ? "steps" : "referent";
    else if (integration === "full") msdp = "status";
  } else if (msdpDetail || integration === "full") {
    // Pas encore de suivi : la piste MSDP n'a rien à montrer, sauf le bouton pour la démarrer.
    msdp = msdpDetail ? "detail" : "status";
  }

  if (integration === "none" && (msdp === "none" || !input.followUp.exists)) return null;

  const msdpSide = msdpDetail && !input.isIntegrationSide;
  return {
    integration,
    integrationCollapsed: msdpSide,
    msdp,
    primary: msdpSide && input.followUp.exists ? "msdp" : "integration",
    canStartMsdp: input.canStartFollowUp && !input.followUp.exists,
    canShareWithBerger: input.followUp.exists && (input.isMsdpAssignee || input.careQualify || input.isMsdpTeam),
    canQualifyMsdp: input.careQualify,
    canEditTraining: input.trainingRole || input.isMsdpAssignee,
  };
}
