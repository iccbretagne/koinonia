"use client";

import { useMemo, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import BookCover from "@/components/bookshop/BookCover";
import { useStoredView } from "@/components/bookshop/useStoredView";
import Button from "@/components/ui/Button";
import DataTable, { type DataTableSort } from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import SearchInput from "@/components/ui/SearchInput";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import type { BookshopBookView } from "@/modules/bookshop";
import { bookCompleteness, COMPLETENESS_GAP_LABEL, COMPLETENESS_GAPS, type CompletenessGap } from "@/modules/bookshop/schemas";
import { euro } from "../_components/useBookshopApi";
import BookModal from "./BookModal";

type View = "table" | "covers";
type State = "active" | "packs" | "retired" | "all";
type Completeness = "" | "incomplete" | "low" | CompletenessGap;
type Stock = Record<string, { total: number; low: boolean }>;
type Row = BookshopBookView & { stock: number; low: boolean; gaps: CompletenessGap[] };

const VIEWS = ["table", "covers"] as const;
const SORTS = [
  { value: "title", label: "Titre" },
  { value: "author", label: "Auteur" },
  { value: "category", label: "Catégorie" },
  { value: "price", label: "Prix" },
  { value: "stock", label: "Stock" },
];
const coverSrc = (b: BookshopBookView) => (b.hasCover ? `/api/bookshop/books/${b.id}/cover?v=${encodeURIComponent(b.updatedAt)}` : null);

function compare(a: Row, b: Row, key: string): number {
  if (key === "price") return a.price - b.price;
  if (key === "stock") return a.stock - b.stock;
  const pick = (r: Row) => (key === "author" ? r.author : key === "category" ? r.category : r.title) ?? "";
  // Les fiches sans valeur se rangent en fin de liste, quel que soit le sens.
  if (!pick(a) !== !pick(b)) return pick(a) ? -1 : 1;
  return pick(a).localeCompare(pick(b), "fr", { sensitivity: "base" });
}

/**
 * Catalogue, vue gestionnaire (spec 097, lot 8a) : Tableau (colonnes triables, stock,
 * complétude) ou Couvertures, filtres repris d'eLib (catégorie, état, complétude).
 */
export default function CatalogClient({
  books,
  stock,
  suggestions,
  canManage,
}: {
  readonly books: BookshopBookView[];
  readonly stock: Stock;
  readonly suggestions: { categories: string[]; publishers: string[] };
  readonly canManage: boolean;
}) {
  const [view, setView] = useStoredView<View>("koinonia-bookshop-catalog-view", VIEWS, "table");
  const [q, setQ] = useState("");
  const [state, setState] = useState<State>("active");
  const [category, setCategory] = useState("");
  const [completeness, setCompleteness] = useState<Completeness>("");
  const [sort, setSort] = useState<DataTableSort>({ key: "title", dir: "asc" });
  const [editing, setEditing] = useState<BookshopBookView | "new" | null>(null);

  const all = useMemo<Row[]>(() => books.map((b) => ({ ...b, stock: stock[b.id]?.total ?? 0, low: stock[b.id]?.low ?? false, gaps: bookCompleteness(b) })), [books, stock]);
  const categories = useMemo(() => [...new Set(books.map((b) => b.category).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr")), [books]);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const code = needle.replace(/[\s-]/g, "");
    const filtered = all.filter(
      (b) =>
        (state === "all" || (state === "active" && b.active) || (state === "retired" && !b.active) || (state === "packs" && b.isPack && b.active)) &&
        (!category || (category === "—" ? !b.category : b.category === category)) &&
        (!completeness || (completeness === "incomplete" ? b.gaps.length > 0 : completeness === "low" ? b.low : b.gaps.includes(completeness))) &&
        (!needle ||
          b.title.toLowerCase().includes(needle) ||
          (b.author ?? "").toLowerCase().includes(needle) ||
          (b.publisher ?? "").toLowerCase().includes(needle) ||
          (b.code ?? "").toLowerCase().includes(code))
    );
    const dir = sort.dir === "asc" ? 1 : -1;
    return filtered.sort((a, b) => dir * compare(a, b, sort.key) || compare(a, b, "title"));
  }, [all, q, state, category, completeness, sort]);

  const filtering = !!(q || category || completeness || state !== "active");
  const reset = () => {
    setQ("");
    setCategory("");
    setCompleteness("");
    setState("active");
  };

  // Le livre ouvert suit les données rafraîchies après un enregistrement.
  const open = editing === "new" ? "new" : editing ? (books.find((b) => b.id === editing.id) ?? editing) : null;

  const empty =
    books.length === 0 ? (
      <EmptyState icon={BookOpen} title="Le catalogue est vide" description={canManage ? "Ajoutez un premier livre, ou cherchez-le par son ISBN." : "Les responsables de la librairie ajoutent les livres."} />
    ) : (
      <EmptyState size="sm" title="Aucun livre pour ces critères" action={<Button variant="secondary" size="sm" onClick={reset}>Effacer les filtres</Button>} />
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput aria-label="Rechercher un livre" placeholder="Titre, auteur, éditeur, ISBN…" value={q} onChange={(e) => setQ(e.target.value)} className="md:flex-1" />
        <SegmentedControl<View>
          label="Affichage"
          value={view}
          onChange={setView}
          options={[
            { value: "table", label: "Tableau" },
            { value: "covers", label: "Couvertures" },
          ]}
        />
        {canManage && (
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="size-4" /> Nouveau livre
          </Button>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Select
          label="État"
          value={state}
          onChange={(e) => setState(e.target.value as State)}
          options={[
            { value: "active", label: "Actifs" },
            { value: "packs", label: "Packs seuls" },
            { value: "retired", label: "Retirés" },
            { value: "all", label: "Tous" },
          ]}
        />
        <Select label="Catégorie" value={category} onChange={(e) => setCategory(e.target.value)} options={[{ value: "", label: "Toutes" }, ...categories.map((c) => ({ value: c, label: c })), { value: "—", label: "Sans catégorie" }]} />
        <Select
          label="Complétude"
          value={completeness}
          onChange={(e) => setCompleteness(e.target.value as Completeness)}
          options={[
            { value: "", label: "Toutes les fiches" },
            { value: "incomplete", label: "À compléter" },
            ...COMPLETENESS_GAPS.map((g) => ({ value: g, label: COMPLETENESS_GAP_LABEL[g] })),
            { value: "low", label: "Stock faible" },
          ]}
        />
        {view === "covers" && <Select label="Trier par" value={sort.key} onChange={(e) => setSort({ key: e.target.value, dir: e.target.value === "stock" || e.target.value === "price" ? "desc" : "asc" })} options={SORTS} />}
      </div>

      <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted" aria-live="polite">
        {rows.length} livre{rows.length > 1 ? "s" : ""}
        {filtering && (
          <Button variant="ghost" size="sm" onClick={reset}>
            Effacer les filtres
          </Button>
        )}
      </p>

      {view === "table" ? (
        <DataTable
          data={rows}
          sort={sort}
          onSortChange={setSort}
          columns={[
            {
              header: "Titre",
              primary: true,
              sortKey: "title",
              defaultSortDir: "asc",
              accessor: (b) => (
                <span className="flex items-center gap-3">
                  <BookCover src={coverSrc(b)} title={b.title} size="sm" />
                  <span className="flex flex-col">
                    <span className="font-semibold text-ink">{b.title}</span>
                    {b.author && <span className="text-sm text-ink-muted">{b.author}</span>}
                  </span>
                </span>
              ),
            },
            { header: "Code", accessor: (b) => b.code ?? "—", hideOnMobile: true },
            { header: "Catégorie", sortKey: "category", defaultSortDir: "asc", accessor: (b) => b.category ?? "—", hideOnMobile: true },
            { header: "Prix", sortKey: "price", accessor: (b) => euro(b.price), align: "right" },
            { header: "Stock", sortKey: "stock", align: "right", accessor: (b) => <StockCell row={b} /> },
            { header: "État", accessor: (b) => <StateChips row={b} /> },
          ]}
          actions={(b) => (
            <Button variant="ghost" size="sm" onClick={() => setEditing(b)}>
              {canManage ? "Modifier" : "Voir"}
            </Button>
          )}
          emptyState={empty}
        />
      ) : rows.length ? (
        <ul className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5" aria-label="Livres du catalogue">
          {rows.map((b) => (
            <li key={b.id}>
              <button
                type="button"
                onClick={() => setEditing(b)}
                className="flex w-full flex-col gap-2 rounded-card p-1 text-left transition-colors duration-120 hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
                aria-label={`${canManage ? "Modifier" : "Voir"} ${b.title}`}
              >
                <BookCover src={coverSrc(b)} title={b.title} className="w-full" />
                <span className="line-clamp-2 font-semibold leading-snug text-ink">{b.title}</span>
                {b.author && <span className="-mt-1 line-clamp-1 text-sm text-ink-muted">{b.author}</span>}
                <span className="flex flex-wrap items-center gap-1 text-sm">
                  <span className="font-semibold tabular-nums text-ink">{euro(b.price)}</span>
                  <StockCell row={b} />
                </span>
                <StateChips row={b} />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        empty
      )}

      {open && (
        <BookModal
          key={open === "new" ? "new" : open.id}
          book={open === "new" ? null : open}
          books={books}
          suggestions={suggestions}
          canManage={canManage}
          onClose={() => setEditing(null)}
          onCreated={(b) => setEditing(b)}
        />
      )}
    </div>
  );
}

function StockCell({ row }: { readonly row: Row }) {
  if (!row.active) return <span className="text-ink-subtle">—</span>;
  if (row.stock <= 0) return <StatusChip tone="danger">Épuisé</StatusChip>;
  if (row.low) return <StatusChip tone="warning">{row.stock} · faible</StatusChip>;
  return <span className="tabular-nums text-ink">{row.stock}</span>;
}

function StateChips({ row }: { readonly row: Row }) {
  if (!row.isPack && row.active && !row.gaps.length) return null;
  return (
    <span className="flex flex-wrap gap-1">
      {row.isPack && <StatusChip tone="info">Pack</StatusChip>}
      {!row.active && <StatusChip tone="neutral">Retiré</StatusChip>}
      {row.gaps.length > 0 && (
        <span title={row.gaps.map((g) => COMPLETENESS_GAP_LABEL[g]).join(", ")}>
          <StatusChip tone="warning">À compléter ({row.gaps.length})</StatusChip>
        </span>
      )}
    </span>
  );
}
