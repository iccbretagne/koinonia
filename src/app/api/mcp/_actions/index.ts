import type { AssistantViewer } from "@/core/assistant";
import type { McpActionDef } from "./common";
import { PERSONAL_ACTIONS } from "./personal";
import { PLANNING_ACTIONS } from "./planning";
import { DELEGATE_ACTIONS } from "./delegate";
import { REPORT_ACTIONS } from "./report";
import { EVENT_ACTIONS } from "./events";
import { SERVING_ACTIONS } from "./serving";
import { TICKETING_ACTIONS } from "./ticketing";
import { TICKET_VISUAL_ACTIONS } from "./ticket-visual";
import { SITE_ACTIONS } from "./site";
import { TRANSFER_ACTIONS } from "./event-transfer";
import { CAMPAIGN_ACTIONS } from "./campaigns";
import { PORTAL_ACTIONS } from "./portal";
import { GUIDE_ACTIONS } from "./guide";
import { MEDIA_ACTIONS } from "./media";

/**
 * Catalogue des actions d'un assistant IA (spec 081) : lot 2 (sa propre fiche STAR) et lot 3
 * (actions des responsables). Toutes exigent la case « actions confirmées » (portée `write`) ;
 * chacune n'est proposée qu'au compte qui peut la faire dans l'application.
 */
export const MCP_ACTIONS: McpActionDef[] = [...PERSONAL_ACTIONS, ...PLANNING_ACTIONS, ...DELEGATE_ACTIONS, ...REPORT_ACTIONS, ...EVENT_ACTIONS, ...SERVING_ACTIONS, ...TICKETING_ACTIONS, ...SITE_ACTIONS, ...TRANSFER_ACTIONS, ...TICKET_VISUAL_ACTIONS, ...CAMPAIGN_ACTIONS, ...PORTAL_ACTIONS, ...GUIDE_ACTIONS, ...MEDIA_ACTIONS];

/**
 * Actions qui ne font qu'ajouter (créer, déclarer, envoyer). Toute autre confirmation remplace,
 * retire ou publie : elle est annoncée `destructiveHint` au client IA, qui peut alors redemander
 * l'accord. Une action absente de cette liste est donc annoncée par excès, jamais par défaut.
 */
const ADDITIVE_ACTIONS: ReadonlySet<string> = new Set([
  "declare_unavailability",
  "declare_unavailability_for",
  "remind_unanswered",
  "create_events",
  "reserve_room",
  "create_interview_slots",
  "create_media_events",
  "media_import_ticket",
  "media_export_ticket",
  "create_ticketing_event",
  "duplicate_ticketing_event",
  "import_ticketing_event",
  "add_ticketing_walkin",
  "upload_ticketing_site_asset",
  "upload_ticketing_ticket_image",
  "upload_portal_asset",
  "upload_guide_asset",
]);

export const isDestructive = (action: McpActionDef) => action.kind === "confirm" && !ADDITIVE_ACTIONS.has(action.action);

export function actionsFor(viewer: AssistantViewer, write: boolean): McpActionDef[] {
  return write ? MCP_ACTIONS.filter((a) => a.available(viewer)) : [];
}

export * from "./common";
export * from "./personal";
export * from "./draft";
export * from "./planning";
export * from "./delegate";
export * from "./report";
export * from "./events";
export * from "./serving";
export * from "./ticketing";
export * from "./site";
export * from "./event-transfer";
export * from "./campaigns";
export * from "./portal";
export * from "./guide";
export * from "./media";
