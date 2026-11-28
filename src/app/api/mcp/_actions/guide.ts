import { guideChapters, guideDocumentSchema, readerDocument } from "@/modules/integration/schemas";
import { paths } from "@/lib/paths";
import { quoted } from "@/core/assistant";
import { contentActions, type ContentView } from "./content";
import type { McpActionDef } from "./common";

/**
 * Guide du conseiller par l'assistant (spec 094) : contenu privé, outils proposés aux seuls
 * rédacteurs (`guideEditor`) ; un lecteur n'en reçoit aucun. Jamais de dossier d'intégration.
 */

const integration = () => import("@/modules/integration");

export const GUIDE_ACTIONS: McpActionDef[] = contentActions({
  key: "guide",
  label: "guide du conseiller",
  readName: "integration_guide",
  module: "integration",
  predicates: { edit: "guideEditor", publish: "guideEditor" },
  usage: {
    schema: guideDocumentSchema,
    lastPage: "Le guide garde au moins un chapitre.",
    automaticPage: "Cette page est automatique : seules les pages composées ont des bandes et des blocs.",
    theme: false,
  },
  pdf: true,
  detailByPage: true,
  blockList: "voir describe_guide_blocks",
  screen: () => paths.integration.guideEdit(),
  access: async (ctx) => {
    const access = await (await import("@/modules/integration/auth")).getGuideAccess(ctx.session, ctx.churchId);
    return { edit: access.edit, publish: access.edit };
  },
  view: async (ctx): Promise<ContentView> => (await integration()).getGuideDraft(ctx.churchId, ctx.session.user.id),
  extras: async () => ({ lines: ["Contenu réservé aux personnes habilitées : aucun accès public."], structured: {} }),
  publishSummary: async (_ctx, view) => [
    "Chapitres que verront les lecteurs :",
    ...guideChapters(readerDocument(view.draft)).map(
      ({ page, children }) => `- ${quoted(page.title, 80)}${children.length ? ` (${children.map((c) => quoted(c.title, 80)).join(", ")})` : ""}`
    ),
  ],
  published: async (ctx) => (await integration()).publishedGuideDocument(ctx.churchId),
  save: async (ctx, document, updatedAt) => (await integration()).saveGuideDraft(ctx.churchId, ctx.session.user.id, document, updatedAt),
  publish: async (ctx, updatedAt) => (await integration()).publishGuide(ctx.churchId, ctx.session.user.id, updatedAt),
  unpublish: async (ctx) => (await integration()).unpublishGuide(ctx.churchId, ctx.session.user.id),
  assets: {
    list: async (ctx) =>
      (await (await integration()).listGuideAssets(ctx.churchId)).map((a) => ({ id: a.id, kind: a.kind, name: a.name, alt: a.alt, detail: ` ${Math.round(a.bytes / 1024)} Ko`, usedIn: a.usedIn })),
    stage: async (ctx, buffer, meta) => (await integration()).stageGuideAsset(ctx.churchId, ctx.session.user.id, buffer, meta),
    confirm: async (ctx, assetId) => (await integration()).confirmGuideAsset(ctx.churchId, assetId, ctx.session.user.id),
    state: async (ctx, assetId) => (await integration()).guideAssetState(ctx.churchId, assetId),
    pendingCount: async (ctx) => (await integration()).pendingGuideAssetCount(ctx.churchId),
    maxPending: async () => (await integration()).MAX_PENDING_GUIDE_ASSETS,
    remove: async (ctx, assetId) => (await integration()).deleteGuideAsset(ctx.churchId, assetId, ctx.session.user.id),
  },
});
