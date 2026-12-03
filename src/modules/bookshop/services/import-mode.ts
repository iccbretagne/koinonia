/**
 * Mode reprise (spec 097, lot 2) : tant que la bascule depuis eLib n'est pas prononcée, la
 * librairie de l'église se consulte mais rien ne peut y être saisi. Vérifié côté serveur sur
 * toute écriture.
 */
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/errors";

export interface BookshopImportState {
  importing: boolean;
  importedAt: string | null;
  /** Résumé du dernier contrôle (`ok`, nombre d'écarts et d'anomalies). */
  report: { ok: boolean; differences: number; blocking: number; warnings: number } | null;
}

export async function bookshopImportState(churchId: string): Promise<BookshopImportState> {
  const s = await prisma.bookshopSettings.findUnique({ where: { churchId }, select: { importStatus: true, importedAt: true, importReport: true } });
  return {
    importing: s?.importStatus === "IMPORTING",
    importedAt: s?.importedAt?.toISOString() ?? null,
    report: (s?.importReport as BookshopImportState["report"]) ?? null,
  };
}

export const IMPORT_MODE_MESSAGE = "Librairie en mode reprise depuis eLib : consultation seulement jusqu'à la bascule";

/** Refuse toute écriture pendant la reprise (409). */
export async function assertBookshopWritable(churchId: string): Promise<void> {
  const s = await prisma.bookshopSettings.findUnique({ where: { churchId }, select: { importStatus: true } });
  if (s?.importStatus === "IMPORTING") throw new ApiError(409, IMPORT_MODE_MESSAGE);
}

/**
 * Ce qui reste à faire avant la bascule, dit en clair pour l'équipe (bandeau du mode reprise) :
 * écarts de totaux et anomalies bloquantes sont autant de points à corriger dans eLib.
 */
export function importBannerText(report: BookshopImportState["report"]): string | null {
  if (!report) return null;
  const points = report.differences + report.blocking;
  if (report.ok || points === 0) return "Données conformes, prêtes pour la bascule.";
  return `${points} point${points > 1 ? "s" : ""} à corriger dans eLib avant la bascule.`;
}
