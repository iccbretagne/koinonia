"use client";

import { useMemo, useState } from "react";
import { BookOpen, Plus } from "lucide-react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import SearchInput from "@/components/ui/SearchInput";
import SegmentedControl from "@/components/ui/SegmentedControl";
import StatusChip from "@/components/ui/StatusChip";
import type { BookshopBookView } from "@/modules/bookshop";
import { euro } from "../_components/useBookshopApi";
import BookModal from "./BookModal";

type Filter = "active" | "retired" | "all";

export default function CatalogClient({
  books,
  suggestions,
  canManage,
}: {
  readonly books: BookshopBookView[];
  readonly suggestions: { categories: string[]; publishers: string[] };
  readonly canManage: boolean;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("active");
  const [editing, setEditing] = useState<BookshopBookView | "new" | null>(null);

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const code = needle.replace(/[\s-]/g, "");
    return books.filter(
      (b) =>
        (filter === "all" || (filter === "active" ? b.active : !b.active)) &&
        (!needle ||
          b.title.toLowerCase().includes(needle) ||
          (b.author ?? "").toLowerCase().includes(needle) ||
          (b.publisher ?? "").toLowerCase().includes(needle) ||
          (b.code ?? "").toLowerCase().includes(code))
    );
  }, [books, q, filter]);

  // Le livre ouvert suit les données rafraîchies après un enregistrement.
  const open = editing === "new" ? "new" : editing ? (books.find((b) => b.id === editing.id) ?? editing) : null;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput aria-label="Rechercher un livre" placeholder="Titre, auteur, éditeur, ISBN…" value={q} onChange={(e) => setQ(e.target.value)} className="md:flex-1" />
        <SegmentedControl<Filter>
          label="Livres affichés"
          value={filter}
          onChange={setFilter}
          options={[
            { value: "active", label: "Actifs" },
            { value: "retired", label: "Retirés" },
            { value: "all", label: "Tous" },
          ]}
        />
        {canManage && (
          <Button variant="primary" onClick={() => setEditing("new")}>
            <Plus aria-hidden="true" className="size-4" /> Nouveau livre
          </Button>
        )}
      </div>
      <DataTable
        data={rows}
        columns={[
          {
            header: "Titre",
            primary: true,
            accessor: (b) => (
              <span className="flex items-center gap-3">
                {b.hasCover ? (
                  // eslint-disable-next-line @next/next/no-img-element -- couverture privée servie par l'API, droits revérifiés
                  <img src={`/api/bookshop/books/${b.id}/cover?v=${encodeURIComponent(b.updatedAt)}`} alt="" className="h-12 w-9 shrink-0 rounded-chip object-cover" loading="lazy" />
                ) : (
                  <span aria-hidden="true" className="grid h-12 w-9 shrink-0 place-items-center rounded-chip bg-surface-sunken text-ink-subtle">
                    <BookOpen className="size-4" />
                  </span>
                )}
                <span className="flex flex-col">
                  <span className="font-semibold text-ink">{b.title}</span>
                  {b.author && <span className="text-sm text-ink-muted">{b.author}</span>}
                </span>
              </span>
            ),
          },
          { header: "Code", accessor: (b) => b.code ?? "—", hideOnMobile: true },
          { header: "Catégorie", accessor: (b) => b.category ?? "—", hideOnMobile: true },
          { header: "Prix", accessor: (b) => euro(b.price), align: "right" },
          {
            header: "État",
            accessor: (b) => (
              <span className="flex flex-wrap gap-1">
                {b.isPack && <StatusChip tone="info">Pack</StatusChip>}
                {!b.active && <StatusChip tone="neutral">Retiré</StatusChip>}
              </span>
            ),
          },
        ]}
        actions={(b) => (
          <Button variant="ghost" size="sm" onClick={() => setEditing(b)}>
            {canManage ? "Modifier" : "Voir"}
          </Button>
        )}
        emptyState={
          books.length === 0 ? (
            <EmptyState icon={BookOpen} title="Le catalogue est vide" description={canManage ? "Ajoutez un premier livre, ou cherchez-le par son ISBN." : "Les responsables de la librairie ajoutent les livres."} />
          ) : (
            <EmptyState size="sm" title="Aucun livre pour cette recherche" />
          )
        }
      />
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
