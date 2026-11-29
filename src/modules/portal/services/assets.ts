/**
 * Images du portail (spec 094). Comme pour les sites d'événement : le fichier déposé n'est jamais
 * servi tel quel, seules des variantes WebP réencodées (sans métadonnées) sont gardées.
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { deleteFile, readStoredFile, storeFile } from "@/lib/file-storage";
import { processImage } from "@/lib/site-engine/images";
import { assetIdsOf, assetUsagesOf, withoutHidden, type SiteDocument } from "@/lib/site-engine/site-schemas";
import { portalDocumentSchema } from "../schemas";

interface StoredVariant {
  w: number;
  key: string;
  bytes: number;
}

const variantList = (value: unknown): StoredVariant[] =>
  Array.isArray(value) ? (value as StoredVariant[]).filter((v) => v && typeof v.w === "number" && typeof v.key === "string").sort((a, b) => a.w - b.w) : [];

const clean = (value: string | undefined) => (value ?? "").replace(/[\u0000-\u001f]/g, " ").trim();

const read = (value: unknown): SiteDocument | null => {
  const parsed = value ? portalDocumentSchema.safeParse(value) : null;
  return parsed?.success ? (parsed.data as unknown as SiteDocument) : null;
};

async function portalOf(churchId: string) {
  const portal = await prisma.churchPortal.findUnique({ where: { churchId }, select: { id: true, draft: true, published: true } });
  if (!portal) throw new ApiError(404, "Portail introuvable");
  return portal;
}

/** Plafond d'images en attente de confirmation (aperçus de l'assistant IA). */
export const MAX_PENDING_ASSETS = 10;

/** Traite et stocke l'image sous une ligne « en attente » (invisible, purgée si non confirmée). */
export async function stageAsset(churchId: string, buffer: Buffer, meta: { alt: string; name?: string }) {
  const alt = clean(meta.alt);
  if (!alt) throw new ApiError(400, "Le texte alternatif de l'image est obligatoire");
  if (alt.length > 200) throw new ApiError(400, "Texte alternatif trop long (200 caractères au plus)");
  const portal = await portalOf(churchId);
  const processed = await processImage(buffer);
  const largest = processed.variants[processed.variants.length - 1];
  const name = clean(meta.name).slice(0, 120);
  // `pending` tant que les fichiers ne sont pas écrits : la ligne n'est alors ni servie ni listée.
  const asset = await prisma.churchPortalAsset.create({
    data: { portalId: portal.id, key: "pending", width: processed.width, height: processed.height, bytes: largest.data.length, name, alt },
  });
  const base = `portal/${churchId}/${asset.id}`;
  const stored: StoredVariant[] = processed.variants.map((v, i) => ({ w: v.w, key: i === processed.variants.length - 1 ? `${base}.webp` : `${base}-${v.w}.webp`, bytes: v.data.length }));
  try {
    for (const [i, v] of processed.variants.entries()) await storeFile(stored[i].key, v.data, "image/webp");
    await prisma.churchPortalAsset.update({ where: { id: asset.id }, data: { variants: stored as unknown as object } });
  } catch (error) {
    await Promise.all(stored.map((s) => deleteFile(s.key).catch(() => undefined)));
    await prisma.churchPortalAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
    throw error;
  }
  return { id: asset.id, name, alt, width: processed.width, height: processed.height, bytes: largest.data.length };
}

/** Finalise une image en attente du portail de `churchId` ; refuse si elle a été purgée entre-temps. */
export async function confirmAsset(churchId: string, assetId: string, userId: string) {
  const asset = await prisma.churchPortalAsset.findFirst({ where: { id: assetId, portal: { churchId }, key: "pending" } });
  const variants = variantList(asset?.variants);
  if (!asset || !variants.length) throw new ApiError(409, "L'image en attente n'existe plus (purgée ou déjà confirmée)");
  await prisma.churchPortalAsset.update({ where: { id: assetId }, data: { key: variants[variants.length - 1].key } });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "ChurchPortalAsset", entityId: assetId, details: { bytes: asset.bytes, name: asset.name } });
  return { id: asset.id, width: asset.width, height: asset.height };
}

/** Dépôt direct (écran) : traitement puis confirmation immédiate. */
export async function uploadAsset(churchId: string, userId: string, buffer: Buffer, meta: { alt: string; name?: string }) {
  const staged = await stageAsset(churchId, buffer, meta);
  return confirmAsset(churchId, staged.id, userId);
}

export async function assetState(churchId: string, assetId: string): Promise<{ pending: boolean } | null> {
  const row = await prisma.churchPortalAsset.findFirst({ where: { id: assetId, portal: { churchId } }, select: { key: true } });
  return row && { pending: row.key === "pending" };
}

export function pendingAssetCount(churchId: string): Promise<number> {
  return prisma.churchPortalAsset.count({ where: { portal: { churchId }, key: "pending" } });
}

/** Images jamais confirmées depuis plus d'une heure : fichiers et lignes supprimés. */
export async function purgePendingAssets(now = new Date()): Promise<number> {
  const stale = await prisma.churchPortalAsset.findMany({ where: { key: "pending", createdAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) } }, select: { id: true, variants: true } });
  for (const row of stale) {
    for (const v of variantList(row.variants)) await deleteFile(v.key).catch(() => undefined);
    await prisma.churchPortalAsset.deleteMany({ where: { id: row.id, key: "pending" } });
  }
  return stale.length;
}

export async function listAssets(churchId: string) {
  const portal = await portalOf(churchId);
  const rows = await prisma.churchPortalAsset.findMany({ where: { portalId: portal.id, key: { not: "pending" } }, orderBy: { createdAt: "asc" } });
  const draft = read(portal.draft);
  const published = read(portal.published);
  const where = (doc: SiteDocument | null, id: string) => (doc ? assetUsagesOf(doc).filter((u) => u.assetId === id).map((u) => u.where) : []);
  return rows.map((r) => ({ id: r.id, name: r.name, alt: r.alt, width: r.width, height: r.height, usedIn: { draft: where(draft, r.id), published: where(published, r.id) } }));
}

/** Suppression refusée si l'image est utilisée par le brouillon ou par la version publiée. */
export async function deleteAsset(churchId: string, assetId: string, userId: string) {
  const portal = await portalOf(churchId);
  const asset = await prisma.churchPortalAsset.findFirst({ where: { id: assetId, portalId: portal.id } });
  if (!asset) throw new ApiError(404, "Image introuvable");
  const used = [read(portal.draft), read(portal.published)].flatMap((doc, i) =>
    doc ? assetUsagesOf(doc).filter((u) => u.assetId === assetId).map((u) => `${i ? "version publiée" : "brouillon"} › ${u.where}`) : []
  );
  if (used.length) throw new ApiError(409, `Image utilisée, suppression refusée : ${used.join(" ; ")}`);
  await prisma.churchPortalAsset.delete({ where: { id: assetId } });
  for (const key of new Set([asset.key, ...variantList(asset.variants).map((v) => v.key)])) if (key !== "pending") await deleteFile(key).catch(() => undefined);
  await logAudit({ userId, churchId, action: "DELETE", entityType: "ChurchPortalAsset", entityId: assetId });
}

async function fileOf(asset: { key: string; variants: unknown }, width?: number) {
  const variants = variantList(asset.variants);
  const key = width && variants.length ? (variants.find((v) => v.w >= width) ?? variants[variants.length - 1]).key : asset.key;
  const buffer = await readStoredFile(key);
  return buffer ? { buffer } : null;
}

/** Lecture privée : une image du portail de `churchId`, et d'aucun autre. */
export async function readAsset(churchId: string, assetId: string, width?: number) {
  const asset = await prisma.churchPortalAsset.findFirst({ where: { id: assetId, portal: { churchId }, key: { not: "pending" } }, select: { key: true, variants: true } });
  return asset ? fileOf(asset, width) : null;
}

/** Lecture publique : seulement si la version **publiée** à cette adresse montre l'image. */
export async function readPublishedAsset(slug: string, assetId: string, width?: number) {
  const asset = await prisma.churchPortalAsset.findFirst({
    where: { id: assetId, portal: { slug }, key: { not: "pending" } },
    select: { key: true, variants: true, portal: { select: { published: true } } },
  });
  const published = read(asset?.portal.published);
  if (!asset || !published || !assetIdsOf(withoutHidden(published)).has(assetId)) return null;
  return fileOf(asset, width);
}
