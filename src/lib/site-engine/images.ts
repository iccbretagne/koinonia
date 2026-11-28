import { ApiError } from "@/lib/errors";

/**
 * Traitement d'image pur du moteur de pages (spec 084, extrait pour le portail, spec 094) : type vérifié
 * sur le contenu, SVG assaini, variantes WebP réencodées sans métadonnées. Aucune dépendance de module.
 */

export const MAX_BYTES = 8 * 1024 * 1024;
export const MAX_SIDE = 8000;
export const MAX_PIXELS = 40_000_000;
export const MIN_SIDE = 16;
export const VARIANT_WIDTHS = [640, 1280, 2400] as const;
/** Densité de rastérisation d'un SVG (72 dpi = taille nominale). */
const SVG_DENSITY = 150;

export function sniffImage(buffer: Buffer): string | null {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return "image/jpeg";
  if (buffer.length > 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buffer.length > 12 && buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP") return "image/webp";
  return null;
}

// ─── Entrées ─────────────────────────────────────────────────────────────────

/** SVG ? Le contenu doit commencer (prologue XML, commentaires, doctype) par `<svg`. */
export function sniffSvg(buffer: Buffer): boolean {
  // Lecture pas à pas plutôt qu'une regex à répétitions imbriquées (backtracking exponentiel).
  let rest = buffer.subarray(0, 4096).toString("utf8").replace(/^﻿/, "").trimStart();
  const skip = (open: string, close: string): boolean => {
    if (!rest.toLowerCase().startsWith(open)) return false;
    const end = rest.indexOf(close, open.length);
    if (end < 0) return false;
    rest = rest.slice(end + close.length).trimStart();
    return true;
  };
  skip("<?xml", "?>");
  while (skip("<!--", "-->"));
  if (/^<!doctype[^>[]*>/i.test(rest)) rest = rest.slice(rest.indexOf(">") + 1).trimStart();
  return /^<svg[\s>]/i.test(rest);
}

/** Un SVG ne doit rien charger ni exécuter : ni entité, ni script, ni objet étranger, ni référence externe. */
export function assertSafeSvg(buffer: Buffer): void {
  const text = buffer.toString("utf8");
  // UTF-16 ou octets nuls : les contrôles textuels ci-dessous ne verraient rien.
  if (buffer.includes(0) || text.includes("\uFFFD")) throw new ApiError(400, "SVG refusé : encodage non pris en charge (UTF-8 attendu)");
  if (/@import/i.test(text)) throw new ApiError(400, "SVG refusé : références externes non autorisées");
  if (/<!ENTITY|<script|<foreignObject|<iframe|<embed|<object/i.test(text)) throw new ApiError(400, "SVG refusé : contenu actif ou entités non autorisés");
  for (const m of text.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) {
    if (!/^(#|data:image\/(png|jpe?g|webp);)/i.test(m[1].trim())) throw new ApiError(400, "SVG refusé : références externes non autorisées");
  }
  for (const m of text.matchAll(/url\(\s*["']?([^"')]*)/gi)) {
    if (!m[1].trim().startsWith("#") && !/^data:image\//i.test(m[1].trim())) throw new ApiError(400, "SVG refusé : références externes non autorisées");
  }
}

/** Base64 brut ou data-URL → octets (même limite de poids que les autres images). */
export function decodeBase64Image(input: string): Buffer {
  const raw = input.trim().replace(/^data:[^;,]*(;[^;,]*)*;base64,/i, "");
  if (raw.length > Math.ceil((MAX_BYTES * 4) / 3) + 8) throw new ApiError(400, "Image trop lourde (8 Mo au plus)");
  if (!raw || !/^[A-Za-z0-9+/\s]+={0,2}\s*$/.test(raw)) throw new ApiError(400, "Image illisible : base64 invalide");
  const buffer = Buffer.from(raw, "base64");
  if (buffer.length > MAX_BYTES) throw new ApiError(400, "Image trop lourde (8 Mo au plus)");
  return buffer;
}

export interface ProcessedImage {
  width: number;
  height: number;
  source: "jpeg" | "png" | "webp" | "svg";
  variants: { w: number; data: Buffer; height: number }[];
}

/** Valide (poids, type sur le contenu, dimensions) et produit les variantes WebP. */
export async function processImage(buffer: Buffer): Promise<ProcessedImage> {
  if (buffer.length > MAX_BYTES) throw new ApiError(400, "Image trop lourde (8 Mo au plus)");
  const raster = sniffImage(buffer);
  const svg = !raster && sniffSvg(buffer);
  if (!raster && !svg) throw new ApiError(400, "Format d'image non pris en charge (JPEG, PNG, WebP ou SVG)");
  if (svg) assertSafeSvg(buffer);
  const sharp = (await import("sharp")).default;
  const open = () => sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: "error", ...(svg ? { density: SVG_DENSITY } : {}) });
  try {
    // Dimensions après orientation (EXIF 5 à 8 : côtés échangés).
    const meta = await open().metadata();
    const swap = ((meta as { orientation?: number }).orientation ?? 1) >= 5;
    const w0 = (swap ? meta.height : meta.width) ?? 0;
    const h0 = (swap ? meta.width : meta.height) ?? 0;
    if (Math.min(w0, h0) < MIN_SIDE) throw new ApiError(400, `Image trop petite (${MIN_SIDE} px au moins de chaque côté)`);
    if (Math.max(w0, h0) > MAX_SIDE || w0 * h0 > MAX_PIXELS) throw new ApiError(400, "Image trop grande (8000 px de côté et 40 millions de pixels au plus)");
    const widths = [...new Set([...VARIANT_WIDTHS.filter((w) => w < w0), Math.min(w0, VARIANT_WIDTHS[VARIANT_WIDTHS.length - 1])])];
    const variants: ProcessedImage["variants"] = [];
    for (const w of widths) {
      // Pas de `withMetadata` : sharp retire EXIF, ICC et XMP.
      const out = await open().rotate().resize({ width: w, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer({ resolveWithObject: true });
      variants.push({ w: out.info.width, data: out.data, height: out.info.height });
    }
    const largest = variants[variants.length - 1];
    return { width: largest.w, height: largest.height, source: svg ? "svg" : (raster!.slice(6) as "jpeg" | "png" | "webp"), variants };
  } catch (error) {
    if (error instanceof ApiError) throw error;
    if (/pixel limit/i.test(String((error as Error)?.message))) throw new ApiError(400, "Image trop grande (8000 px de côté et 40 millions de pixels au plus)");
    throw new ApiError(400, "L'image n'a pas pu être utilisée (fichier endommagé ou trop grand)");
  }
}
