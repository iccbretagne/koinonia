/** Opérations sur les chapitres du brouillon (pures) : l'accueil reste toujours en première page. */
import { pageSlug, type SiteDocument, type SitePage } from "@/lib/site-engine/site-schemas";
import { GUIDE_RESERVED_SLUGS } from "@/modules/integration/schemas";

export function addChapter(doc: SiteDocument, parent?: string): number {
  let n = doc.pages.length + 1;
  while (doc.pages.some((p) => p.slug === `chapitre-${n}`)) n++;
  const page: SitePage = { title: parent ? "Nouveau sous-chapitre" : "Nouveau chapitre", slug: `chapitre-${n}`, inMenu: true, kind: "content", sections: [], ...(parent && { parent }) };
  // Un sous-chapitre se range après les sous-chapitres existants de son parent.
  const last = parent ? doc.pages.reduce((found, p, i) => (p.slug === parent || p.parent === parent ? i : found), 0) : doc.pages.length - 1;
  doc.pages.splice(last + 1, 0, page);
  return last + 1;
}

/** Position du chapitre voisin de même niveau, ou -1 (l'accueil ne bouge pas). */
export function siblingOf(doc: SiteDocument, index: number, dir: -1 | 1): number {
  const page = doc.pages[index];
  if (index === 0) return -1;
  for (let i = index + dir; i > 0 && i < doc.pages.length; i += dir) {
    if (doc.pages[i].parent === page.parent) return i;
  }
  return -1;
}

/** Échange avec le voisin de même niveau ; renvoie la nouvelle position. */
export function moveChapter(doc: SiteDocument, index: number, dir: -1 | 1): number {
  const other = siblingOf(doc, index, dir);
  if (other < 0) return index;
  [doc.pages[index], doc.pages[other]] = [doc.pages[other], doc.pages[index]];
  return other;
}

/** Les sous-chapitres d'un chapitre supprimé remontent d'un niveau : rien n'est perdu en cascade. */
export function removeChapter(doc: SiteDocument, index: number): void {
  if (index === 0) return;
  const [removed] = doc.pages.splice(index, 1);
  for (const page of doc.pages) if (page.parent === removed.slug) delete page.parent;
}

/** Renomme l'adresse d'un chapitre et suit ses sous-chapitres ; renvoie le motif d'un refus. */
export function renameChapter(doc: SiteDocument, index: number, slug: string): string | null {
  const old = doc.pages[index].slug;
  if (slug === old) return null;
  const parsed = pageSlug.safeParse(slug);
  const error = !parsed.success ? "Lettres minuscules, chiffres et tirets, 40 caractères au plus" : GUIDE_RESERVED_SLUGS.includes(slug) ? "Adresse réservée" : doc.pages.some((p) => p.slug === slug) ? "Adresse déjà utilisée" : null;
  if (error) return error;
  doc.pages[index].slug = slug;
  for (const page of doc.pages) if (page.parent === old) page.parent = slug;
  return null;
}
