/**
 * Recherche de fiche par ISBN ou par titre (spec 097, lot 1 ; décision 10 de l'étude : la
 * recherche dans les boutiques d'éditeurs d'eLib est reprise). Portage simplifié de
 * `covers/providers.ts` d'eLib : Open Library, Google Books et les boutiques Shopify déclarées
 * par l'église. Tout passe par `safeFetchJson` (garde SSRF) ; un fournisseur injoignable est
 * ignoré. Les suggestions sont **proposées**, jamais enregistrées d'office.
 */
import { safeFetchJson } from "@/lib/safe-fetch";
import { listPublisherSites } from "./settings";

export interface BookSuggestion {
  source: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  publisher: string | null;
  isbn: string | null;
  description: string | null;
  price: number | null;
  coverUrl: string | null;
}

type Fetcher = (url: string) => Promise<unknown>;

// ─── ISBN ─────────────────────────────────────────────────────────────────────

/** ISBN-13 normalisé (un ISBN-10 valide est converti), ou null si la clé est fausse. */
export function parseIsbn(raw: string | null | undefined): string | null {
  const v = (raw ?? "").replace(/[\s-]/g, "").toUpperCase();
  if (/^\d{9}[\dX]$/.test(v)) {
    const sum = [...v].reduce((acc, c, i) => acc + (c === "X" ? 10 : Number(c)) * (10 - i), 0);
    if (sum % 11 !== 0) return null;
    const core = `978${v.slice(0, 9)}`;
    return core + check13(core);
  }
  if (/^97[89]\d{10}$/.test(v)) return check13(v.slice(0, 12)) === v[12] ? v : null;
  return null;
}

function check13(twelve: string): string {
  const sum = [...twelve].reduce((acc, c, i) => acc + Number(c) * (i % 2 ? 3 : 1), 0);
  return String((10 - (sum % 10)) % 10);
}

const str = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v.trim() : null);
const stripHtml = (v: unknown): string | null => {
  const s = str(v);
  return s ? s.replace(/<[^<>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim().slice(0, 5000) || null : null;
};
const https = (v: unknown): string | null => {
  const s = str(v);
  if (!s) return null;
  try {
    const u = new URL(s.startsWith("//") ? `https:${s}` : s.replace(/^http:/, "https:"));
    return u.protocol === "https:" ? u.toString() : null;
  } catch {
    return null;
  }
};

// ─── Fournisseurs ─────────────────────────────────────────────────────────────

async function openLibrary(isbn: string, get: Fetcher): Promise<BookSuggestion[]> {
  // `api/books` répond sans redirection (contrairement à `/isbn/…`), que `safeFetchJson` refuse.
  const data = (await get(`https://openlibrary.org/api/books?bibkeys=ISBN:${isbn}&format=json&jscmd=data`)) as Record<string, Record<string, unknown>>;
  const book = data?.[`ISBN:${isbn}`];
  const title = str(book?.title);
  if (!title) return [];
  const names = (list: unknown) => (Array.isArray(list) ? list.map((a) => str((a as { name?: unknown })?.name)).filter(Boolean).join(", ") || null : null);
  return [
    {
      source: "Open Library",
      title,
      subtitle: str(book.subtitle),
      author: names(book.authors),
      publisher: names(book.publishers),
      isbn,
      description: null,
      price: null,
      // Les couvertures d'Open Library redirigent vers archive.org : non téléchargeables ici.
      coverUrl: null,
    },
  ];
}

async function googleBooks(query: { isbn: string | null; title: string | null }, get: Fetcher): Promise<BookSuggestion[]> {
  const q = query.isbn ? `isbn:${query.isbn}` : query.title ? `intitle:${query.title}` : null;
  if (!q) return [];
  const data = (await get(`https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(q)}&maxResults=6`)) as { items?: { volumeInfo?: Record<string, unknown> }[] };
  return (data?.items ?? []).flatMap((item) => {
    const vi = item.volumeInfo ?? {};
    const title = str(vi.title);
    if (!title) return [];
    const ids = Array.isArray(vi.industryIdentifiers) ? (vi.industryIdentifiers as { identifier?: unknown }[]).map((i) => parseIsbn(str(i.identifier))).filter(Boolean) : [];
    const links = (vi.imageLinks ?? {}) as Record<string, unknown>;
    return [
      {
        source: "Google Books",
        title,
        subtitle: str(vi.subtitle),
        author: Array.isArray(vi.authors) ? vi.authors.filter((a) => typeof a === "string").join(", ") || null : null,
        publisher: str(vi.publisher),
        isbn: (ids[0] as string | undefined) ?? null,
        description: stripHtml(vi.description),
        price: null,
        coverUrl: https(links.extraLarge ?? links.large ?? links.medium ?? links.small ?? links.thumbnail),
      },
    ];
  });
}

async function shopify(site: { publisher: string; url: string }, query: { isbn: string | null; title: string | null }, get: Fetcher): Promise<BookSuggestion[]> {
  const term = query.isbn ?? query.title;
  if (!term) return [];
  const suggest = (await get(`${site.url}/search/suggest.json?q=${encodeURIComponent(term)}&resources[type]=product&resources[limit]=6`)) as {
    resources?: { results?: { products?: { handle?: unknown; url?: unknown }[] } };
  };
  const handles = (suggest?.resources?.results?.products ?? [])
    .map((p) => str(p.handle) ?? str(p.url)?.split("/").pop()?.split("?")[0] ?? null)
    .filter((h): h is string => !!h && /^[\w-]+$/.test(h))
    .slice(0, 4);
  const results = await Promise.all(
    handles.map(async (handle) => {
      try {
        const detail = (await get(`${site.url}/products/${handle}.json`)) as { product?: Record<string, unknown> };
        const p = detail?.product;
        const title = str(p?.title);
        if (!p || !title) return null;
        const variants = Array.isArray(p.variants) ? (p.variants as { barcode?: unknown; sku?: unknown; price?: unknown }[]) : [];
        const match = variants.find((v) => query.isbn && (parseIsbn(str(v.barcode)) === query.isbn || parseIsbn(str(v.sku)) === query.isbn));
        // Recherche par ISBN : seule une variante portant cet ISBN fait foi.
        if (query.isbn && !match) return null;
        const variant = match ?? variants[0];
        const image = (p.image as { src?: unknown } | undefined)?.src ?? (Array.isArray(p.images) ? (p.images[0] as { src?: unknown })?.src : null);
        const price = Number(variant?.price);
        return {
          source: site.publisher,
          title,
          subtitle: null,
          author: null,
          publisher: str(p.vendor) ?? site.publisher,
          isbn: parseIsbn(str(variant?.barcode)) ?? parseIsbn(str(variant?.sku)),
          description: stripHtml(p.body_html),
          price: Number.isFinite(price) && price > 0 ? price : null,
          coverUrl: https(image),
        } satisfies BookSuggestion;
      } catch {
        return null;
      }
    })
  );
  return results.filter((r): r is NonNullable<typeof r> => r !== null);
}

/**
 * Suggestions pour un ISBN (ou un titre). Les boutiques d'éditeurs déclarées passent en premier ;
 * `publisher` restreint aux boutiques de cet éditeur quand il en a une.
 */
export async function lookupBook(churchId: string, input: { q: string; publisher?: string | null }, get: Fetcher = safeFetchJson): Promise<BookSuggestion[]> {
  const isbn = parseIsbn(input.q);
  const title = isbn ? null : input.q.trim().slice(0, 200) || null;
  if (!isbn && !title) return [];
  const query = { isbn, title };
  const sites = await listPublisherSites(churchId, { activeOnly: true });
  const own = input.publisher ? sites.filter((s) => s.publisher.toLowerCase() === input.publisher!.toLowerCase()) : [];
  const stores = (own.length ? own : sites).filter((s) => s.engine === "shopify").slice(0, 5);
  const safe = (p: Promise<BookSuggestion[]>) => p.catch(() => [] as BookSuggestion[]);
  const batches = await Promise.all([
    ...stores.map((s) => safe(shopify(s, query, get))),
    safe(googleBooks(query, get)),
    isbn ? safe(openLibrary(isbn, get)) : Promise.resolve([]),
  ]);
  return batches.flat().slice(0, 12);
}
