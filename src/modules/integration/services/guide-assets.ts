/**
 * Images et documents PDF du guide du conseiller (spec 094). Contenu privé : préfixe de stockage
 * propre (`integration-guide/<churchId>/…`), jamais d'adresse publique ni d'adresse signée — le
 * fichier est relu et servi par la route, qui vérifie les droits à chaque appel. Une image est
 * réencodée en WebP (jamais le fichier déposé) ; un PDF est reconnu à son contenu.
 */
import { prisma } from "@/lib/prisma";
import { logAudit } from "@/lib/audit";
import { ApiError } from "@/lib/errors";
import { deleteFile, readStoredFile, storeFile } from "@/lib/file-storage";
import { PDF_MAX_BYTES, isPdf } from "@/lib/pdf";
import { processImage } from "@/lib/site-engine/images";
import { assetIdsOf, assetUsagesOf } from "@/lib/site-engine/site-schemas";
import { readerDocument } from "../guide-schemas";
import { ensureGuide, readGuideDocument } from "./guide";

interface StoredVariant {
  w: number;
  key: string;
  bytes: number;
}

const variantList = (value: unknown): StoredVariant[] =>
  Array.isArray(value) ? (value as StoredVariant[]).filter((v) => v && typeof v.w === "number" && typeof v.key === "string").sort((a, b) => a.w - b.w) : [];

const clean = (value: string | undefined) => (value ?? "").replace(/[\u0000-\u001f]/g, " ").trim();

export interface GuideAssetMeta {
  kind: "image" | "pdf";
  alt?: string;
  name?: string;
}

/** Plafond de fichiers en attente de confirmation (aperçus de l'assistant IA). */
export const MAX_PENDING_GUIDE_ASSETS = 10;

/** Vérifie, traite et stocke le fichier sous une ligne « en attente » (invisible, purgée si non confirmée). */
export async function stageGuideAsset(churchId: string, userId: string, buffer: Buffer, meta: GuideAssetMeta) {
  const pdf = meta.kind === "pdf";
  const alt = clean(meta.alt);
  const name = clean(meta.name).slice(0, 120);
  if (pdf) {
    if (buffer.length > PDF_MAX_BYTES) throw new ApiError(413, "Document trop lourd (10 Mo au plus)");
    if (!isPdf(buffer)) throw new ApiError(400, "Seuls les documents PDF sont acceptés");
  } else {
    if (!alt) throw new ApiError(400, "Le texte alternatif de l'image est obligatoire");
    if (alt.length > 200) throw new ApiError(400, "Texte alternatif trop long (200 caractères au plus)");
  }
  const guide = await ensureGuide(churchId, userId);
  const processed = pdf ? null : await processImage(buffer);
  const variants = processed?.variants ?? [];
  const bytes = processed ? variants[variants.length - 1].data.length : buffer.length;
  // `pending` tant que les fichiers ne sont pas écrits : la ligne n'est alors ni servie ni listée.
  const asset = await prisma.integrationGuideAsset.create({
    data: {
      guideId: guide.id,
      kind: pdf ? "PDF" : "IMAGE",
      key: "pending",
      width: processed?.width ?? 0,
      height: processed?.height ?? 0,
      bytes,
      name: name || (pdf ? "Document" : ""),
      alt: pdf ? "" : alt,
    },
  });
  const base = `integration-guide/${churchId}/${asset.id}`;
  const files = processed
    ? variants.map((v, i) => ({ w: v.w, key: i === variants.length - 1 ? `${base}.webp` : `${base}-${v.w}.webp`, data: v.data, mime: "image/webp" }))
    : [{ w: 0, key: `${base}.pdf`, data: buffer, mime: "application/pdf" }];
  try {
    for (const file of files) await storeFile(file.key, file.data, file.mime);
    await prisma.integrationGuideAsset.update({ where: { id: asset.id }, data: { variants: files.map((f) => ({ w: f.w, key: f.key, bytes: f.data.length })) } });
  } catch (error) {
    await Promise.all(files.map((f) => deleteFile(f.key).catch(() => undefined)));
    await prisma.integrationGuideAsset.delete({ where: { id: asset.id } }).catch(() => undefined);
    throw error;
  }
  return { id: asset.id, kind: meta.kind, name: name || (pdf ? "Document" : ""), alt: pdf ? "" : alt, width: processed?.width ?? 0, height: processed?.height ?? 0, bytes };
}

/** Finalise un fichier en attente du guide de `churchId` ; refuse s'il a été purgé entre-temps. */
export async function confirmGuideAsset(churchId: string, assetId: string, userId: string) {
  const asset = await prisma.integrationGuideAsset.findFirst({ where: { id: assetId, guide: { churchId }, key: "pending" } });
  const variants = variantList(asset?.variants);
  if (!asset || !variants.length) throw new ApiError(409, "Le fichier en attente n'existe plus (purgé ou déjà confirmé)");
  await prisma.integrationGuideAsset.update({ where: { id: assetId }, data: { key: variants[variants.length - 1].key } });
  await logAudit({ userId, churchId, action: "CREATE", entityType: "IntegrationGuideAsset", entityId: assetId, details: { kind: asset.kind === "PDF" ? "pdf" : "image", bytes: asset.bytes } });
  return { id: asset.id };
}

/** Dépôt direct (écran) : traitement puis confirmation immédiate. */
export async function uploadGuideAsset(churchId: string, userId: string, buffer: Buffer, meta: GuideAssetMeta) {
  const staged = await stageGuideAsset(churchId, userId, buffer, meta);
  return confirmGuideAsset(churchId, staged.id, userId);
}

export async function guideAssetState(churchId: string, assetId: string): Promise<{ pending: boolean } | null> {
  const row = await prisma.integrationGuideAsset.findFirst({ where: { id: assetId, guide: { churchId } }, select: { key: true } });
  return row && { pending: row.key === "pending" };
}

export function pendingGuideAssetCount(churchId: string): Promise<number> {
  return prisma.integrationGuideAsset.count({ where: { guide: { churchId }, key: "pending" } });
}

/** Fichiers jamais confirmés depuis plus d'une heure : supprimés, fichiers et lignes. */
export async function purgePendingGuideAssets(now = new Date()): Promise<number> {
  const stale = await prisma.integrationGuideAsset.findMany({ where: { key: "pending", createdAt: { lt: new Date(now.getTime() - 60 * 60 * 1000) } }, select: { id: true, variants: true } });
  for (const row of stale) {
    for (const v of variantList(row.variants)) await deleteFile(v.key).catch(() => undefined);
    await prisma.integrationGuideAsset.deleteMany({ where: { id: row.id, key: "pending" } });
  }
  return stale.length;
}

/** Bibliothèque du rédacteur, avec les emplois de chaque fichier. */
export async function listGuideAssets(churchId: string) {
  const guide = await prisma.integrationGuide.findUnique({ where: { churchId }, select: { id: true, draft: true, published: true } });
  if (!guide) return [];
  const rows = await prisma.integrationGuideAsset.findMany({ where: { guideId: guide.id, key: { not: "pending" } }, orderBy: { createdAt: "asc" } });
  const docs = [readGuideDocument(guide.draft), readGuideDocument(guide.published)];
  const [draft, published] = docs.map((doc) => (doc ? assetUsagesOf(doc) : []));
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind === "PDF" ? ("pdf" as const) : ("image" as const),
    name: r.name,
    alt: r.alt,
    bytes: r.bytes,
    usedIn: { draft: draft.filter((u) => u.assetId === r.id).map((u) => u.where), published: published.filter((u) => u.assetId === r.id).map((u) => u.where) },
  }));
}

/** Suppression refusée si le fichier sert au brouillon ou à la version publiée. */
export async function deleteGuideAsset(churchId: string, assetId: string, userId: string) {
  const asset = await prisma.integrationGuideAsset.findFirst({
    where: { id: assetId, guide: { churchId } },
    include: { guide: { select: { draft: true, published: true } } },
  });
  if (!asset) throw new ApiError(404, "Fichier introuvable");
  const used = [readGuideDocument(asset.guide.draft), readGuideDocument(asset.guide.published)].flatMap((doc, i) =>
    doc ? assetUsagesOf(doc).filter((u) => u.assetId === assetId).map((u) => `${i ? "version publiée" : "brouillon"} › ${u.where}`) : []
  );
  if (used.length) throw new ApiError(409, `Fichier utilisé, suppression refusée : ${used.join(" ; ")}`);
  await prisma.integrationGuideAsset.delete({ where: { id: assetId } });
  for (const key of new Set([asset.key, ...variantList(asset.variants).map((v) => v.key)])) if (key !== "pending") await deleteFile(key).catch(() => undefined);
  await logAudit({ userId, churchId, action: "DELETE", entityType: "IntegrationGuideAsset", entityId: assetId });
}

export interface GuideFile {
  buffer: Buffer;
  kind: "image" | "pdf";
  name: string;
}

/**
 * Un fichier du guide de `churchId`, et d'aucun autre. Un lecteur (`editor: false`) n'obtient que
 * ce que montre la version publiée : ni brouillon, ni chapitre ou bloc masqué.
 */
export async function readGuideAsset(churchId: string, assetId: string, { editor, width }: { editor: boolean; width?: number }): Promise<GuideFile | null> {
  const asset = await prisma.integrationGuideAsset.findFirst({
    where: { id: assetId, guide: { churchId }, key: { not: "pending" } },
    select: { key: true, variants: true, kind: true, name: true, guide: { select: { published: true } } },
  });
  if (!asset) return null;
  if (!editor) {
    const published = readGuideDocument(asset.guide.published);
    if (!published || !assetIdsOf(readerDocument(published)).has(assetId)) return null;
  }
  const variants = variantList(asset.variants);
  const key = width && variants.length ? (variants.find((v) => v.w >= width) ?? variants[variants.length - 1]).key : asset.key;
  const buffer = await readStoredFile(key);
  return buffer ? { buffer, kind: asset.kind === "PDF" ? "pdf" : "image", name: asset.name } : null;
}
