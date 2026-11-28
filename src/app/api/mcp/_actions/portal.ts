import { portalDocumentSchema } from "@/modules/portal/schemas";
import { publicOrigin } from "@/modules/mcp";
import { prisma } from "@/lib/prisma";
import { paths } from "@/lib/paths";
import { journeyHref, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { quoted } from "@/core/assistant";
import { contentActions, type ContentView } from "./content";
import type { ActionContext, McpActionDef } from "./common";

/**
 * Portail d'accueil par l'assistant (spec 094) : droit de préparation (`portalEditor`) pour le
 * brouillon et les images, droit de publication (`portalPublisher`) pour publier ou retirer.
 */

const portal = () => import("@/modules/portal");

/** Adresse publique et démarches que le public ne verra pas, comme sur l'écran. */
async function publicState(ctx: ActionContext, document: SiteDocument) {
  const view = await (await portal()).getPortal(ctx.churchId, ctx.session.user.id);
  const church = await prisma.church.findUnique({ where: { id: ctx.churchId }, select: { slug: true } });
  const { portalJourneys } = await import("@/app/bienvenue/_journeys");
  const { portalWarnings } = await import("@/app/(auth)/personnes/portail-accueil/warnings");
  const { journeys } = await portalJourneys(ctx.churchId, church?.slug ?? null);
  return { address: `${publicOrigin()}/bienvenue/${view.slug}`, warnings: portalWarnings(document, (target) => journeyHref(journeys, target) !== null) };
}

export const PORTAL_ACTIONS: McpActionDef[] = contentActions({
  key: "portal",
  label: "portail d'accueil",
  readName: "integration_portal",
  module: "portal",
  predicates: { edit: "portalEditor", publish: "portalPublisher" },
  usage: {
    schema: portalDocumentSchema,
    lastPage: "Le portail garde au moins une page.",
    automaticPage: "Cette page est automatique : seules les pages composées ont des bandes et des blocs.",
    theme: true,
  },
  pdf: false,
  detailByPage: false,
  blockList: "voir describe_portal_blocks",
  screen: () => paths.portail(),
  access: async (ctx) => (await import("@/modules/portal/auth")).getPortalAccess(ctx.session, ctx.churchId),
  view: async (ctx): Promise<ContentView> => (await portal()).getPortal(ctx.churchId, ctx.session.user.id),
  extras: async (ctx, view) => {
    const state = await publicState(ctx, view.draft);
    return {
      lines: [`Adresse publique${view.published ? "" : " (après publication)"} : ${state.address}`, ...state.warnings.map((w) => `ATTENTION : ${quoted(w, 200)}`)],
      structured: state,
    };
  },
  publishSummary: async (ctx, view) => {
    const state = await publicState(ctx, view.draft);
    return [`Visible de tous à l'adresse ${state.address}`, ...state.warnings.map((w) => `ATTENTION : ${quoted(w, 200)}`)];
  },
  published: async (ctx) => (await portal()).publishedPortalDocument(ctx.churchId),
  save: async (ctx, document, updatedAt) => (await portal()).saveDraft(ctx.churchId, ctx.session.user.id, document, updatedAt),
  publish: async (ctx, updatedAt) => (await portal()).publish(ctx.churchId, ctx.session.user.id, updatedAt),
  unpublish: async (ctx) => (await portal()).unpublish(ctx.churchId, ctx.session.user.id),
  assets: {
    list: async (ctx) =>
      (await (await portal()).listAssets(ctx.churchId)).map((a) => ({ id: a.id, kind: "image" as const, name: a.name, alt: a.alt, detail: ` ${a.width}×${a.height}`, usedIn: a.usedIn })),
    stage: async (ctx, buffer, meta) => (await portal()).stageAsset(ctx.churchId, buffer, meta),
    confirm: async (ctx, assetId) => (await portal()).confirmAsset(ctx.churchId, assetId, ctx.session.user.id),
    state: async (ctx, assetId) => (await portal()).assetState(ctx.churchId, assetId),
    pendingCount: async (ctx) => (await portal()).pendingAssetCount(ctx.churchId),
    maxPending: async () => (await portal()).MAX_PENDING_ASSETS,
    remove: async (ctx, assetId) => (await portal()).deleteAsset(ctx.churchId, assetId, ctx.session.user.id),
  },
});
