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

export async function uploadAsset(churchId: string, userId: string, buffer: Buffer, meta: { alt: string; name?: string }) {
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
    await prisma.churchPortalAsset.update({ where: { id: asset.id }, data: { key: stored[stored.length - 1].key, variants: stored as unknown as object } });
  } catch (error) {
    await Promise.all(stored.map((s) => deleteFile(s.key).catch(() => undefined)));
    await prisma.churchPortalAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
    throw error;
  }
  await logAudit({ userId, churchId, action: "CREATE", entityType: "ChurchPortalAsset", entityId: asset.id, details: { bytes: largest.data.length, name } });
  return { id: asset.id, width: processed.width, height: processed.height };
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
