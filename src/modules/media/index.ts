export { createMediaShareToken, validateMediaShareToken, getTokenUrlPath, isTokenExpired, generateToken, collectionPhotoWhere, isCollectionFileSelected, resolveDownloadData, resolveGalleryData, resolveCollectionData, resolveValidatorData } from "./services/tokens";
export type { CollectionConfig, ResolvedMediaData, ResolvedGalleryData, ResolvedMediaEntry, ResolvedCollectionData, ResolvedValidatorEventData, ResolvedValidatorProjectData } from "./services/tokens";
export { processImage, validatePhotoFile, getExtensionFromMimeType, ALLOWED_PHOTO_MIME_TYPES, MAX_PHOTO_SIZE } from "./services/image";
export { MAX_FILE_SIZE, validateMediaFile } from "./services/files";
export {
  uploadFile as uploadMediaFile,
  deleteMediaFile,
  getSignedThumbnailUrl,
  getSignedOriginalUrl,
  getSignedDownloadUrl,
  getPhotoOriginalKey,
  getPhotoThumbnailKey,
  getFileOriginalKey,
  getFileThumbnailKey,
  getZipKey,
  getVersionOriginalKey,
  getVersionThumbnailKey,
  getS3ObjectStream,
  createMultipartUpload,
  getSignedPartUrl,
  completeMultipartUpload,
  abortMultipartUpload,
  getQuarantineKey,
  getSignedPutUrl,
  fileExists,
  getObjectSize,
  downloadFile,
} from "@/modules/storage";

export { listActiveShares, countActiveShares, revokeShare } from "./services/shares";
export type { ShareScope, ShareSource, ActiveShare } from "./services/shares";

export { mediaModule } from "./manifest";

export {
  listLibraryItems,
  listLibrarySources,
  resolveLibraryOriginals,
  decodeGalleryCursor,
  encodeGalleryCursor,
  GALLERY_PAGE_MAX,
  GALLERY_ZIP_MAX,
} from "./services/library";
export type { GalleryFilters, GalleryItem, GalleryPage, GallerySource, GalleryKind, LibraryOriginal } from "./services/library";
export {
  listGalleryGrants,
  upsertGalleryGrant,
  updateGalleryGrant,
  deleteGalleryGrant,
  searchChurchUsersForGrant,
} from "./services/gallery-grants";
export type { GalleryGrantView } from "./services/gallery-grants";

// Spec 095 — dépôt de photo partagé (écran + import), événements médias, tickets d'import.
export {
  storeEventPhoto,
  REJECT_NOT_FOUND,
  REJECT_TOO_LARGE,
  REJECT_HASH_MISMATCH,
  REJECT_NOT_A_PHOTO,
} from "./services/photo-upload";
export type { StoreEventPhotoInput, StoreEventPhotoResult } from "./services/photo-upload";
export {
  createMediaEvent,
  findDuplicateMediaEvents,
  normalizeMediaEventName,
  mediaEventDayKey,
  parisDayRange,
} from "./services/events";
export type { CreateMediaEventInput } from "./services/events";
export {
  IMPORT_TICKET_TTL_MS,
  IMPORT_TICKET_MAX_FILES,
  IMPORT_PHOTOS_SCRIPT_PATH,
  IMPORT_TOKEN_PATTERN,
  REJECT_UNFINISHED,
  hashImportToken,
  importQuarantineKey,
  createImportTicket,
  findTicketByToken,
  countTicketItems,
  quotaUsed,
  ticketState,
  touchImportTicket,
  reserveImportItem,
  findTicketItem,
  mediaEventHasPhoto,
  completeImportItem,
  getImportTicket,
  revokeImportTicket,
  listEventImportTickets,
  importStatus,
  runMediaImportMaintenance,
} from "./services/import-tickets";
export type {
  ImportTicketState,
  ImportItemCounts,
  ImportTicketView,
  ImportStatusTicket,
  ReserveResult,
} from "./services/import-tickets";

// Spec 096 — tickets d'export de photos (symétrique de l'import, tables distinctes).
export {
  EXPORT_TICKET_TTL_MS,
  EXPORT_TICKET_MAX_FILES,
  EXPORT_LIST_PAGE,
  EXPORT_PHOTOS_SCRIPT_PATH,
  EXPORT_TOKEN_PATTERN,
  hashExportToken,
  exportFilename,
  createExportTicket,
  findExportTicketByToken,
  countExportItems,
  exportTicketState,
  touchExportTicket,
  exportablePhotos,
  listExportPhotos,
  findExportablePhoto,
  reserveExportItem,
  markExportItem,
  getExportTicket,
  revokeExportTicket,
  listEventExportTickets,
  exportStatus,
  runMediaExportMaintenance,
} from "./services/export-tickets";
export type {
  ExportTicketState,
  ExportItemCounts,
  ExportTicketView,
  ExportStatusTicket,
  ExportListPage,
  ReserveExportResult,
} from "./services/export-tickets";
