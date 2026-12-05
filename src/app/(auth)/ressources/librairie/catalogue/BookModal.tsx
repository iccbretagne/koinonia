"use client";

import { useState } from "react";
import { Search, Trash2 } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import FileInput from "@/components/ui/FileInput";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Switch from "@/components/ui/Switch";
import Textarea from "@/components/ui/Textarea";
import type { BookshopBookView, BookSuggestion } from "@/modules/bookshop";
import { bookCompleteness, booksWithCode, COMPLETENESS_GAP_LABEL } from "@/modules/bookshop/schemas";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

interface Props {
  readonly book: BookshopBookView | null;
  readonly books: BookshopBookView[];
  readonly suggestions: { categories: string[]; publishers: string[] };
  readonly canManage: boolean;
  readonly onClose: () => void;
  readonly onCreated: (book: BookshopBookView) => void;
}

const blank = { code: "", title: "", subtitle: "", series: "", volume: "", author: "", publisher: "", category: "", description: "", price: "", minStock: "2", isPack: false };

export default function BookModal({ book, books, suggestions, canManage, onClose, onCreated }: Props) {
  const { call, busy } = useBookshopApi();
  const [form, setForm] = useState(() =>
    book
      ? {
          code: book.code ?? "",
          title: book.title,
          subtitle: book.subtitle ?? "",
          series: book.series ?? "",
          volume: book.volume ?? "",
          author: book.author ?? "",
          publisher: book.publisher ?? "",
          category: book.category ?? "",
          description: book.description ?? "",
          price: String(book.price),
          minStock: String(book.minStock),
          isPack: book.isPack,
        }
      : blank
  );
  const [found, setFound] = useState<BookSuggestion[] | null>(null);
  const [pendingCoverUrl, setPendingCoverUrl] = useState<string | null>(null);
  const [pack, setPack] = useState(() => book?.packItems.map((i) => ({ bookId: i.bookId, quantity: i.quantity })) ?? []);
  const [addId, setAddId] = useState("");
  const readOnly = !canManage;
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function lookup() {
    const q = form.code.trim() || form.title.trim();
    if (!q) return;
    const res = await call<{ suggestions: BookSuggestion[] }>(`/api/bookshop/lookup?q=${encodeURIComponent(q)}${form.publisher ? `&publisher=${encodeURIComponent(form.publisher)}` : ""}`, { method: "GET" });
    if (res) setFound(res.suggestions);
  }

  function apply(s: BookSuggestion) {
    setForm((f) => ({
      ...f,
      code: f.code || s.isbn || "",
      title: s.title || f.title,
      subtitle: s.subtitle ?? f.subtitle,
      author: s.author ?? f.author,
      publisher: s.publisher ?? f.publisher,
      description: s.description ?? f.description,
      price: f.price || (s.price ? String(s.price) : ""),
    }));
    setPendingCoverUrl(s.coverUrl);
    setFound(null);
  }

  async function save() {
    const payload = {
      code: form.code || null,
      title: form.title,
      subtitle: form.subtitle || null,
      series: form.series || null,
      volume: form.volume || null,
      author: form.author || null,
      publisher: form.publisher || null,
      category: form.category || null,
      description: form.description || null,
      price: Number(form.price.replace(",", ".")),
      minStock: Number(form.minStock),
      isPack: form.isPack,
    };
    const saved = await call<BookshopBookView>(book ? `/api/bookshop/books/${book.id}` : "/api/bookshop/books", { method: book ? "PATCH" : "POST", json: payload }, book ? "Livre enregistré" : "Livre ajouté");
    if (!saved) return;
    if (pendingCoverUrl) {
      await call(`/api/bookshop/books/${saved.id}/cover`, { method: "PUT", json: { url: pendingCoverUrl } }, "Couverture ajoutée");
      setPendingCoverUrl(null);
    }
    if (saved.isPack && JSON.stringify(pack) !== JSON.stringify(book?.packItems.map((i) => ({ bookId: i.bookId, quantity: i.quantity })) ?? [])) {
      await call(`/api/bookshop/books/${saved.id}/pack`, { method: "PUT", json: { items: pack } }, "Composition enregistrée");
    }
    if (!book) onCreated(saved);
  }

  async function uploadCover(files: File[]) {
    if (!book || !files[0]) return;
    const data = new FormData();
    data.append("file", files[0]);
    await call(`/api/bookshop/books/${book.id}/cover`, { method: "PUT", body: data }, "Couverture enregistrée");
  }

  const candidates = books.filter((b) => !b.isPack && b.id !== book?.id && !pack.some((p) => p.bookId === b.id));
  const titleOf = (id: string) => books.find((b) => b.id === id)?.title ?? "Livre";

  // Manques de la fiche enregistrée (lot 8a), lisibles aussi sur téléphone.
  const gaps = book ? bookCompleteness(book) : [];
  // Code partagé : accepté (comme dans eLib), signalé pour éviter une erreur de saisie.
  const sharing = readOnly ? [] : booksWithCode(books, form.code, book?.id);
  return (
    <Modal open onClose={onClose} title={book ? (readOnly ? book.title : "Modifier le livre") : "Nouveau livre"} size="lg">
      <div className="flex flex-col gap-4">
        {gaps.length > 0 && (
          <Alert tone="warning" title="Fiche à compléter">
            {gaps.map((g) => COMPLETENESS_GAP_LABEL[g]).join(" · ")}
          </Alert>
        )}
        {!readOnly && (
          <div className="flex items-end gap-2">
            <Input label="ISBN ou code-barres" value={form.code} onChange={set("code")} inputMode="numeric" className="flex-1" />
            <Button variant="secondary" onClick={lookup} disabled={busy || !(form.code.trim() || form.title.trim())}>
              <Search aria-hidden="true" className="size-4" /> Chercher
            </Button>
          </div>
        )}
        {sharing.length > 0 && (
          <Alert tone="info" title="Code déjà porté par un autre livre">
            {sharing.map((b) => `« ${b.title} »`).join(", ")} : vérifiez le code. S&apos;il est bien partagé (choix de l&apos;éditeur), enregistrez : la caisse et le scanner demanderont lequel.
          </Alert>
        )}
        {found && (
          <div className="flex flex-col gap-2 rounded-card border border-line p-3">
            <p className="text-sm text-ink-muted">{found.length ? "Choisissez une fiche pour préremplir le formulaire :" : "Aucune fiche trouvée. Remplissez le formulaire à la main."}</p>
            {found.map((s, i) => (
              <button key={i} type="button" onClick={() => apply(s)} className="flex min-h-11 items-center gap-3 rounded-control p-2 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus">
                <span className="flex flex-col">
                  <span className="font-semibold text-ink">{s.title}</span>
                  <span className="text-sm text-ink-muted">
                    {[s.author, s.publisher, s.isbn, s.price ? euro(s.price) : null].filter(Boolean).join(" · ")} — {s.source}
                    {s.coverUrl ? " · avec couverture" : ""}
                  </span>
                </span>
              </button>
            ))}
            <Button variant="ghost" size="sm" onClick={() => setFound(null)}>
              Fermer les suggestions
            </Button>
          </div>
        )}
        {readOnly && <Input label="ISBN ou code-barres" value={form.code} readOnly />}
        <Input label="Titre" value={form.title} onChange={set("title")} readOnly={readOnly} required />
        <Input label="Sous-titre" value={form.subtitle} onChange={set("subtitle")} readOnly={readOnly} />
        <div className="grid gap-4 md:grid-cols-[1fr_10rem]">
          <Input label="Série" value={form.series} onChange={set("series")} readOnly={readOnly} list="bookshop-series" maxLength={120} />
          <Input label="Tome" value={form.volume} onChange={set("volume")} readOnly={readOnly} maxLength={20} hint="Un numéro (« 2 ») ou une édition (« AT+NT »)." />
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Auteur" value={form.author} onChange={set("author")} readOnly={readOnly} />
          <Input label="Éditeur" value={form.publisher} onChange={set("publisher")} readOnly={readOnly} list="bookshop-publishers" />
          <Input label="Thème" value={form.category} onChange={set("category")} readOnly={readOnly} list="bookshop-categories" />
          <Input label="Prix de vente (€)" value={form.price} onChange={set("price")} readOnly={readOnly} inputMode="decimal" required />
          <Input label="Seuil de stock faible" value={form.minStock} onChange={set("minStock")} readOnly={readOnly} inputMode="numeric" hint="Repère « stock faible » à ce nombre d'exemplaires ou moins." />
        </div>
        <datalist id="bookshop-series">
          {[...new Set(books.map((b) => b.series).filter((v): v is string => !!v))].sort((a, b) => a.localeCompare(b, "fr")).map((v) => (
            <option key={v} value={v} />
          ))}
        </datalist>
        <datalist id="bookshop-publishers">
          {suggestions.publishers.map((p) => (
            <option key={p} value={p} />
          ))}
        </datalist>
        <datalist id="bookshop-categories">
          {suggestions.categories.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
        <Textarea label="Description" value={form.description} onChange={set("description")} readOnly={readOnly} rows={3} />
        {!readOnly && (!book || !book.isPack || book.packItems.length === 0) && (
          <Switch checked={form.isPack} onChange={(v) => setForm((f) => ({ ...f, isPack: v }))} label="Pack" description="Plusieurs livres vendus ensemble, à un prix propre." />
        )}

        {form.isPack && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 font-semibold text-ink">Composition du pack</legend>
            {pack.length === 0 && <p className="text-sm text-ink-muted">Aucun livre dans ce pack.</p>}
            {pack.map((p, i) => (
              <div key={p.bookId} className="flex items-center gap-2">
                <span className="flex-1 text-ink">{titleOf(p.bookId)}</span>
                <Input
                  label={`Quantité de ${titleOf(p.bookId)}`}
                  hideLabel
                  value={String(p.quantity)}
                  readOnly={readOnly}
                  inputMode="numeric"
                  className="w-20"
                  onChange={(e) => setPack((items) => items.map((it, j) => (j === i ? { ...it, quantity: Math.max(1, Number(e.target.value) || 1) } : it)))}
                />
                {!readOnly && <IconButton icon={Trash2} aria-label={`Retirer ${titleOf(p.bookId)}`} onClick={() => setPack((items) => items.filter((_, j) => j !== i))} />}
              </div>
            ))}
            {!readOnly && candidates.length > 0 && (
              <div className="flex items-end gap-2">
                <Select label="Ajouter un livre" value={addId} onChange={(e) => setAddId(e.target.value)} options={candidates.map((b) => ({ value: b.id, label: b.title }))} placeholder="Choisir…" className="flex-1" />
                <Button
                  variant="secondary"
                  disabled={!addId}
                  onClick={() => {
                    setPack((items) => [...items, { bookId: addId, quantity: 1 }]);
                    setAddId("");
                  }}
                >
                  Ajouter
                </Button>
              </div>
            )}
          </fieldset>
        )}

        {book && (
          <div className="flex flex-col gap-2">
            <span className="font-semibold text-ink">Couverture</span>
            {book.hasCover && (
              // eslint-disable-next-line @next/next/no-img-element -- couverture privée servie par l'API, droits revérifiés
              <img src={`/api/bookshop/books/${book.id}/cover?v=${encodeURIComponent(book.updatedAt)}`} alt={`Couverture de ${book.title}`} className="h-40 w-28 rounded-chip object-cover" />
            )}
            {!readOnly && (
              <div className="flex flex-wrap gap-2">
                <FileInput label="Couverture" hideLabel buttonLabel={book.hasCover ? "Remplacer la couverture" : "Ajouter une couverture"} accept="image/jpeg,image/png,image/webp" onFiles={uploadCover} resetAfterSelect disabled={busy} />
                {book.hasCover && (
                  <Button variant="ghost" disabled={busy} onClick={() => call(`/api/bookshop/books/${book.id}/cover`, { method: "DELETE" }, "Couverture retirée")}>
                    Retirer
                  </Button>
                )}
              </div>
            )}
          </div>
        )}
        {pendingCoverUrl && <p className="text-sm text-ink-muted">La couverture de la fiche choisie sera ajoutée à l&apos;enregistrement.</p>}

        {!readOnly && (
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-between">
            {book ? (
              <Button variant="ghost" disabled={busy} onClick={() => call(`/api/bookshop/books/${book.id}`, { method: "PATCH", json: { active: !book.active } }, book.active ? "Livre retiré du catalogue" : "Livre remis au catalogue")}>
                {book.active ? "Retirer du catalogue" : "Remettre au catalogue"}
              </Button>
            ) : (
              <span />
            )}
            <div className="flex flex-col-reverse gap-2 md:flex-row">
              <Button variant="secondary" onClick={onClose}>
                Fermer
              </Button>
              <Button variant="primary" onClick={save} disabled={busy || !form.title.trim() || !form.price.trim()}>
                {busy ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
