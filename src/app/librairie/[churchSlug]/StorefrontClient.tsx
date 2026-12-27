"use client";

import { useMemo, useState } from "react";
import { BookOpen, Minus, Plus, ShoppingBag, Trash2 } from "lucide-react";
import BookCover from "@/components/bookshop/BookCover";
import BookTitle from "@/components/bookshop/BookTitle";
import { useStoredView } from "@/components/bookshop/useStoredView";
import TurnstileWidget from "@/components/TurnstileWidget";
import { Alert, Button, Checkbox, EmptyState, FilterChip, IconButton, Input, Modal, SearchInput, SegmentedControl, StatusChip, Switch, Textarea } from "@/components/ui";
import type { BookshopStorefrontView } from "@/modules/bookshop";
import { bookFullTitle, bookMatches } from "@/modules/bookshop/schemas";
import { isValidPhone } from "@/lib/phone";
import PhoneInput from "@/components/ui/PhoneInput";

type Book = BookshopStorefrontView["books"][number];
type View = "grid" | "list";
type CartLine = { bookId: string; quantity: number };

const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const MAX_BOOKS = 20;
const VIEWS = ["grid", "list"] as const;

function Availability({ book }: { readonly book: Book }) {
  if (book.fewLeft) return <StatusChip tone="warning">{`Plus que ${book.fewLeft} exemplaire${book.fewLeft > 1 ? "s" : ""}`}</StatusChip>;
  return <StatusChip tone={book.available ? "success" : "neutral"}>{book.available ? "Disponible" : "Sur commande"}</StatusChip>;
}

/**
 * Vitrine publique de la librairie (spec 097, lots 5 et 8a) : une vraie vue de librairie —
 * recherche, rayons, « Disponibles seulement », Mosaïque ou Liste (mémorisé), fiche du livre et
 * réservation toujours à portée (colonne collante sur ordinateur, barre du bas sur mobile).
 * Jamais de quantité : « Disponible » ou « Sur commande ».
 */
export default function StorefrontClient({ preview = false, churchSlug, churchName, books, siteKey, retentionDays }: { readonly preview?: boolean; readonly churchSlug: string; readonly churchName: string; readonly books: Book[]; readonly siteKey: string | null; readonly retentionDays: number }) {
  const [view, setView] = useStoredView<View>("koinonia-bookshop-view", VIEWS, "grid");
  const [q, setQ] = useState("");
  const [category, setCategory] = useState<string | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [opened, setOpened] = useState<Book | null>(null);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [sent, setSent] = useState(false);

  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const categories = useMemo(() => [...new Set(books.map((b) => b.category).filter((c): c is string => !!c))].sort((a, b) => a.localeCompare(b, "fr")), [books]);
  const shown = useMemo(() => {
    return books.filter(
      (b) =>
        (!category || b.category === category) &&
        (!onlyAvailable || b.available) &&
        bookMatches(b, q)
    );
  }, [books, q, category, onlyAvailable]);

  const count = cart.reduce((a, l) => a + l.quantity, 0);
  const total = cart.reduce((a, l) => a + (byId.get(l.bookId)?.price ?? 0) * l.quantity, 0);
  const inCart = (id: string) => cart.find((l) => l.bookId === id)?.quantity ?? 0;
  const add = (id: string) => setCart((c) => (c.some((l) => l.bookId === id) ? c.map((l) => (l.bookId === id ? { ...l, quantity: Math.min(MAX_BOOKS, l.quantity + 1) } : l)) : [...c, { bookId: id, quantity: 1 }]));
  const filtering = !!(q || category || onlyAvailable);
  const coverSrc = (b: Book) => (b.hasCover ? `/api/bookshop/public/${encodeURIComponent(churchSlug)}/covers/${b.id}` : null);

  if (sent) {
    return (
      <Alert tone="success" title="Réservation envoyée">
        La librairie de {churchName} a bien reçu votre réservation ; un email de confirmation vous a été envoyé. Vous serez prévenu(e) dès qu&apos;elle sera disponible.
      </Alert>
    );
  }

  const addButton = (b: Book, className = "") =>
    preview ? null : (
      <Button variant="secondary" size="sm" className={className} onClick={() => add(b.id)} disabled={count >= MAX_BOOKS} aria-label={`Ajouter « ${bookFullTitle(b)} » à ma réservation`}>
        <Plus aria-hidden="true" className="size-4" /> {inCart(b.id) ? `Ajouté (${inCart(b.id)})` : "Réserver"}
      </Button>
    );

  return (
    <div className={`flex flex-col gap-6 ${preview ? "" : "lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start"}`}>
      <div className="flex min-w-0 flex-col gap-4">
        <SearchInput aria-label="Rechercher un livre" placeholder="Titre, auteur, éditeur, ISBN…" value={q} onChange={(e) => setQ(e.target.value)} />
        {categories.length > 0 && (
          <div role="group" aria-label="Rayons" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:flex-wrap md:overflow-visible md:px-0">
            <FilterChip pressed={!category} onClick={() => setCategory(null)} className="shrink-0">
              Tous les livres
            </FilterChip>
            {categories.map((c) => (
              <FilterChip key={c} pressed={category === c} onClick={() => setCategory(category === c ? null : c)} className="shrink-0">
                {c}
              </FilterChip>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Switch checked={onlyAvailable} onChange={setOnlyAvailable} label="Disponibles seulement" />
          <SegmentedControl<View>
            label="Affichage"
            size="sm"
            value={view}
            onChange={setView}
            options={[
              { value: "grid", label: "Mosaïque" },
              { value: "list", label: "Liste" },
            ]}
          />
        </div>
        <p className="text-sm text-ink-muted" aria-live="polite">
          {shown.length} livre{shown.length > 1 ? "s" : ""}
        </p>

        {shown.length === 0 ? (
          <EmptyState
            icon={BookOpen}
            size="sm"
            title="Aucun livre trouvé"
            action={
              filtering ? (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    setQ("");
                    setCategory(null);
                    setOnlyAvailable(false);
                  }}
                >
                  Voir tous les livres
                </Button>
              ) : undefined
            }
          />
        ) : view === "grid" ? (
          <ul className={`grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-3 ${preview ? "lg:grid-cols-5" : "xl:grid-cols-4"}`} aria-label="Livres">
            {shown.map((b) => (
              <li key={b.id} className="flex flex-col gap-2">
                <button type="button" onClick={() => setOpened(b)} className="group flex flex-col gap-2 rounded-card text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                  <BookCover src={coverSrc(b)} title={b.title} className="w-full transition-transform duration-120 group-hover:-translate-y-0.5" />
                  <BookTitle title={b.title} series={b.series} volume={b.volume} lines={2} className="group-hover:underline" />
                  {b.author && <span className="-mt-1 line-clamp-1 text-sm text-ink-muted">{b.author}</span>}
                </button>
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold tabular-nums text-ink">{euro(b.price)}</span>
                  <Availability book={b} />
                </span>
                {addButton(b, "mt-auto self-start")}
              </li>
            ))}
          </ul>
        ) : (
          <ul className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface" aria-label="Livres">
            {shown.map((b) => (
              <li key={b.id} className="flex items-center gap-3 p-3">
                <button type="button" onClick={() => setOpened(b)} className="flex min-w-0 flex-1 items-center gap-3 rounded-control text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                  <BookCover src={coverSrc(b)} title={b.title} size="sm" />
                  <span className="flex min-w-0 flex-col">
                    <BookTitle title={b.title} series={b.series} volume={b.volume} />
                    <span className="truncate text-sm text-ink-muted">{[b.author, b.category].filter(Boolean).join(" · ")}</span>
                    <span className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="font-semibold tabular-nums text-ink">{euro(b.price)}</span>
                      <Availability book={b} />
                    </span>
                  </span>
                </button>
                {addButton(b, "shrink-0")}
              </li>
            ))}
          </ul>
        )}
      </div>

      {!preview && (
        <aside id="ma-reservation" className="scroll-mt-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
          <ReservationPanel
            churchSlug={churchSlug}
            churchName={churchName}
            cart={cart}
            setCart={setCart}
            byId={byId}
            count={count}
            total={total}
            add={add}
            siteKey={siteKey}
            retentionDays={retentionDays}
            onSent={() => setSent(true)}
          />
        </aside>
      )}

      {/* Mobile : la réservation reste à portée sans remonter la page. */}
      {!preview && count > 0 && (
        <div className="sticky bottom-0 -mx-4 border-t border-line bg-surface px-4 py-3 lg:hidden">
          <a href="#ma-reservation" className="flex min-h-11 items-center justify-center gap-2 rounded-control bg-brand px-4 font-semibold text-on-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
            <ShoppingBag aria-hidden="true" className="size-4" /> Ma réservation · {count} livre{count > 1 ? "s" : ""} · {euro(total)}
          </a>
        </div>
      )}

      {opened && (
        <Modal open onClose={() => setOpened(null)} title={bookFullTitle(opened)} size="lg" mobileLayout="sheet">
          <div className="flex flex-col gap-4 sm:flex-row">
            <BookCover src={coverSrc(opened)} title={opened.title} size="lg" className="w-32 self-center sm:w-40 sm:self-start" />
            <div className="flex min-w-0 flex-1 flex-col gap-2">
              {opened.subtitle && <p className="text-ink-muted">{opened.subtitle}</p>}
              {opened.series && <p className="text-sm text-ink-muted">Série : {opened.series}</p>}
              <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                {opened.author && (
                  <>
                    <dt className="text-ink-muted">Auteur</dt>
                    <dd className="text-ink">{opened.author}</dd>
                  </>
                )}
                {opened.publisher && (
                  <>
                    <dt className="text-ink-muted">Éditeur</dt>
                    <dd className="text-ink">{opened.publisher}</dd>
                  </>
                )}
                {opened.category && (
                  <>
                    <dt className="text-ink-muted">Thème</dt>
                    <dd className="text-ink">{opened.category}</dd>
                  </>
                )}
                {opened.code && (
                  <>
                    <dt className="text-ink-muted">ISBN</dt>
                    <dd className="tabular-nums text-ink">{opened.code}</dd>
                  </>
                )}
              </dl>
              <p className="flex flex-wrap items-center gap-2">
                <span className="font-display text-xl font-semibold tabular-nums text-ink">{euro(opened.price)}</span>
                <Availability book={opened} />
              </p>
              {opened.description && <p className="whitespace-pre-line text-ink">{opened.description}</p>}
              {!preview && (
                <Button variant="primary" className="self-start" disabled={count >= MAX_BOOKS} onClick={() => add(opened.id)}>
                  <Plus aria-hidden="true" className="size-4" /> {inCart(opened.id) ? `Ajouté à ma réservation (${inCart(opened.id)})` : "Ajouter à ma réservation"}
                </Button>
              )}
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function ReservationPanel({
  churchSlug,
  churchName,
  cart,
  setCart,
  byId,
  count,
  total,
  add,
  siteKey,
  retentionDays,
  onSent,
}: {
  readonly churchSlug: string;
  readonly churchName: string;
  readonly cart: CartLine[];
  readonly setCart: (fn: (c: CartLine[]) => CartLine[]) => void;
  readonly byId: Map<string, Book>;
  readonly count: number;
  readonly total: number;
  readonly add: (id: string) => void;
  readonly siteKey: string | null;
  readonly retentionDays: number;
  readonly onSent: () => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = count > 0 && count <= MAX_BOOKS && name.trim() && email.trim() && (!phone.trim() || isValidPhone(phone)) && consent && token && !sending;

  async function submit() {
    setSending(true);
    setError(null);
    try {
      const res = await fetch(`/api/bookshop/public/${encodeURIComponent(churchSlug)}/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerName: name, email, phone: phone.trim() || null, note: note || null, lines: cart, consent: true, turnstileToken: token }),
      });
      if (res.ok) {
        onSent();
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "La réservation n'a pas abouti. Réessayez dans un instant.");
    } catch {
      setError("Connexion impossible. Réessayez dans un instant.");
    }
    setSending(false);
    setToken(null);
    setReset((n) => n + 1);
  }

  return (
    <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4" aria-labelledby="reservation-title">
      <h2 id="reservation-title" className="flex items-center gap-2 font-display text-lg font-semibold text-ink">
        <ShoppingBag aria-hidden="true" className="size-5" /> Ma réservation
      </h2>
      {cart.length === 0 ? (
        <p className="text-sm text-ink-muted">Choisissez des livres avec « Réserver ». Le paiement se fait au retrait, à la librairie.</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {cart.map((l) => (
              <li key={l.bookId} className="flex items-center gap-1">
                <span className="min-w-0 flex-1 text-sm text-ink">{byId.has(l.bookId) && bookFullTitle(byId.get(l.bookId)!)}</span>
                <IconButton icon={Minus} size="sm" aria-label={`Un exemplaire de moins de « ${byId.has(l.bookId) ? bookFullTitle(byId.get(l.bookId)!) : ""} »`} onClick={() => setCart((c) => c.map((x) => (x.bookId === l.bookId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))} />
                <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                <IconButton icon={Plus} size="sm" aria-label={`Un exemplaire de plus de « ${byId.has(l.bookId) ? bookFullTitle(byId.get(l.bookId)!) : ""} »`} disabled={count >= MAX_BOOKS} onClick={() => add(l.bookId)} />
                <IconButton icon={Trash2} size="sm" aria-label={`Retirer « ${byId.has(l.bookId) ? bookFullTitle(byId.get(l.bookId)!) : ""} »`} onClick={() => setCart((c) => c.filter((x) => x.bookId !== l.bookId))} />
              </li>
            ))}
          </ul>
          <p className="flex justify-between border-t border-line pt-2 font-semibold text-ink">
            <span>
              {count} livre{count > 1 ? "s" : ""}
            </span>
            <span className="tabular-nums">{euro(total)}</span>
          </p>
          <p className="text-sm text-ink-muted">Le paiement se fait au retrait, à la librairie.</p>
        </>
      )}
      <Input label="Nom et prénom" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
      <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required hint="Pour vous prévenir quand c'est prêt" />
      <PhoneInput label="Téléphone (facultatif)" value={phone} onChange={(e) => setPhone(e.target.value)} />
      <Textarea label="Message (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
      <p className="text-sm text-ink-muted">
        Vos coordonnées servent uniquement à suivre cette réservation par l&apos;équipe de la librairie de {churchName}. Elles sont effacées {retentionDays} jours après le retrait ou l&apos;annulation.
      </p>
      <label className="flex min-h-11 items-center gap-3 text-ink">
        <Checkbox checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>J&apos;accepte l&apos;utilisation de mes coordonnées pour cette réservation.</span>
      </label>
      {siteKey ? <TurnstileWidget siteKey={siteKey} onToken={setToken} resetSignal={reset} /> : <Alert tone="warning">La réservation en ligne est momentanément indisponible. Vous pouvez réserver directement à la librairie.</Alert>}
      {error && <Alert tone="danger">{error}</Alert>}
      <Button variant="primary" disabled={!ready} onClick={() => void submit()}>
        {sending ? "Envoi…" : "Envoyer ma réservation"}
      </Button>
    </section>
  );
}
