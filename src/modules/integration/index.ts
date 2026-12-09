export { integrationBus } from "./bus";
export type { IntegrationEvents } from "./events";
export {
  requireIntegrationAccess,
  requireIntegrationExportAccess,
  requireIntegrationFullAccess,
  requireIntegrationSettingsAccess,
  isIntegrationMember,
  isMsdpMember,
  requireIntegrationDelete,
  canDeleteIntegrationRequest,
  isInIntegrationScope,
  isFunctionTeamMember,
  canEditTraining,
  getJourneyRoles,
  getWelcomeAccess,
} from "./auth";
export { deleteIntegrationRequest } from "./services/deletion";
export type { IntegrationScope } from "./auth";
export {
  EXPORT_COLUMNS,
  buildIntegrationExportRows,
} from "./services/export-service";
export type { IntegrationExportInput } from "./services/export-service";
export {
  buildConfirmationEmail,
  buildBergerNotifEmail,
  buildInactivityEmail,
  notifyBergerAssigned,
  notifyBergerUnassigned,
  notifyIntegrationTeamHandback,
  notifyIntegrationTeamNewRequest,
  runInactivityNotifications,
  DEFAULT_INTEGRATION_SETTINGS,
  getIntegrationSettings,
  getPublicIntakeSettings,
  updateIntegrationSettings,
  relanceDueAt,
  isRelanceDue,
  relanceTargetLabel,
  buildRelanceEmail,
  runWaitingRelanceNotifications,
} from "./services/family-service";
export type { IntegrationDelays, IntegrationSettingsData } from "./services/family-service";
export { buildDefaultPrivacyNotice } from "./services/privacy";
export {
  familyPatchSchema,
  ABANDON_REASON_CODES,
  ABANDON_REASON_LABELS,
  WAITING_STATUSES,
  isWaitingStatus,
  computeFamilyTransitionData,
  computeReopenData,
  statusBeforeAbandon,
  assertNoStaleAssignment,
  contactConsentSchema,
  initialRequestStatusData,
} from "./services/family-state";
export {
  INTENTION_VALUES,
  PRIVACY_NOTICE_MAX,
  intentionSchema,
  isFamilylessIntention,
  INTENTION_LABELS,
  openTracks,
} from "./schemas";
export type { ContactIntention } from "./schemas";
export type { FamilyPatchBody, FamilyRequestState, FamilyActor } from "./services/family-state";
export { recordStatusChange, getRequestHistory, getRequestAccessInfo } from "./services/family-history";
export type { RequestHistoryEntry } from "./services/family-history";

// Guide du conseiller (spec 094)
export { getGuideAccess, isGuideVisible, requireGuideRead, requireGuideEdit } from "./auth";
export type { GuideAccess } from "./auth";
export { getGuideDraft, getPublishedGuide, publishedGuideDocument, saveGuideDraft, publishGuide, unpublishGuide } from "./services/guide";
export type { GuideDraftView, GuidePublishedView } from "./services/guide";
export {
  MAX_PENDING_GUIDE_ASSETS,
  confirmGuideAsset,
  deleteGuideAsset,
  guideAssetState,
  listGuideAssets,
  pendingGuideAssetCount,
  purgePendingGuideAssets,
  readGuideAsset,
  stageGuideAsset,
  uploadGuideAsset,
} from "./services/guide-assets";

// Accueil et suivi à deux pistes (spec 100)
export {
  parisDayBounds,
  welcomeEvents,
  pickWelcomeEvent,
  integrationCounts,
  setIntegrationCount,
  todayForms,
  eventChurchId,
} from "./services/welcome";
export { searchConvertCandidates, phoneDuplicates, markSalvationCall, createConvertFile } from "./services/converts";
export {
  journeyChurchId,
  isJourneyReferent,
  referentJourneyIds,
  ensureJourneyMilestones,
  getJourneyMilestoneConfig,
  listJourneyMilestones,
  saveJourneyMilestones,
  progressByJourney,
  setJourneyProgress,
  journeyStats,
} from "./services/journey-milestones";
export type { JourneyMilestoneConfig } from "./services/journey-milestones";
export type { WelcomeEvent, TodayFormRow } from "./services/welcome";
export { DRAFT_RETENTION_DAYS, createDraft, updateDraft, submitDraft, purgeDrafts, draftFunnel } from "./services/drafts";
export {
  draftAnswersSchema,
  FORM_STEPS,
  FORM_STEP_LABELS,
  WELCOME_COUNT_KEYS,
} from "./schemas";
export type { DraftAnswers, WelcomeCountKey } from "./schemas";

export { integrationLateness, SUPERVISION_STALE_DAYS } from "./services/supervision";

export { integrationModule } from "./manifest";
