"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Camera, CameraOff, Minus, Plus, Send, Trash2 } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import { startBarcodeScanner } from "@/lib/barcode-scanner";
import BookCover from "@/components/bookshop/BookCover";
import BookTitle from "@/components/bookshop/BookTitle";
import { bookFullTitle, bookMatches, booksWithCode } from "@/modules/bookshop/schemas";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

type Book = { id: string; code: string | null; title: string; series: string | null; volume: string | null; cover: string | null; author: string | null; price: number; isPack: boolean; stock: number; byOrigin: { originId: string; name: string; quantity: number }[] };
type Mode = "panier" | "stock" | "reception";
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

function buzz() {
  try {
    navigator.vibrate?.(60);
  } catch {
    // pas de vibreur
  }
}

/** Scanner de la librairie (spec 097, lot 6) : pensé pour le téléphone de l'équipe. */
export default function ScannerClient({ books, origins }: { readonly books: Book[]; readonly origins: { id: string; name: string }[] }) {
  const [mode, setMode] = useState<Mode>("panier");
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [current, setCurrent] = useState<Book | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null);
  /** Code partagé par plusieurs livres (comme dans eLib) : on demande lequel. */
  const [choices, setChoices] = useState<Book[] | null>(null);
  const [cart, setCart] = useState<{ bookId: string; quantity: number }[]>([]);
  const videoRef = useRef<HTMLVideoElement>(null);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  /** Lot 8e : un livre sans code-barres se trouve par son titre, sa série, son tome ou son auteur. */
  const results = useMemo(() => (manual.trim().length >= 2 ? books.filter((b) => bookMatches(b, manual)).slice(0, 8) : []), [books, manual]);
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);

  const select = useCallback((book: Book) => {
    buzz();
    setUnknown(null);
    setChoices(null);
    setManual("");
    setCurrent(book);
    if (modeRef.current === "panier") setCart((c) => (c.some((l) => l.bookId === book.id) ? c.map((l) => (l.bookId === book.id ? { ...l, quantity: l.quantity + 1 } : l)) : [...c, { bookId: book.id, quantity: 1 }]));
  }, []);
  const onCode = useCallback(
    (raw: string) => {
      const found = booksWithCode(books, raw);
      if (found.length === 0) {
        setUnknown(raw);
        setCurrent(null);
        setChoices(null);
        return;
      }
      if (found.length > 1) {
        buzz();
        setUnknown(null);
        setCurrent(null);
        setChoices(found);
        return;
      }
      select(found[0]);
    },
    [books, select]
  );
  useEffect(() => {
    if (!camera || !videoRef.current) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    setCameraError(null);
    startBarcodeScanner(videoRef.current, onCode)
      .then((s) => {
        if (cancelled) s();
        else stop = s;
      })
      .catch(() => {
        setCameraError("Caméra indisponible : autorisez l'accès à l'appareil photo, ou saisissez le code.");
        setCamera(false);
      });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [camera, onCode]);

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl<Mode>
        label="Mode"
        fullWidth
        value={mode}
        onChange={(m) => {
          setMode(m);
          setCurrent(null);
          setUnknown(null);
          setChoices(null);
        }}
        options={[
          { value: "panier", label: "Panier" },
          { value: "stock", label: "Stock" },
          { value: "reception", label: "Réception" },
        ]}
      />

      <div className="flex flex-col gap-2">
        {camera && <video ref={videoRef} className="aspect-[4/3] w-full rounded-card bg-ink object-cover" muted aria-label="Image de la caméra" />}
        <Button variant={camera ? "secondary" : "primary"} onClick={() => setCamera((c) => !c)}>
          {camera ? <CameraOff aria-hidden="true" className="size-4" /> : <Camera aria-hidden="true" className="size-4" />}
          {camera ? "Arrêter la caméra" : "Scanner avec l'appareil photo"}
        </Button>
        {cameraError && <Alert tone="warning">{cameraError}</Alert>}
        <form
          className="flex items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = manual.trim();
            if (!v) return;
            // Un code exact passe par la même règle qu'un scan (code partagé ⇒ « lequel ? ») ;
            // sinon un seul résultat est choisi d'office, plusieurs restent affichés.
            if (booksWithCode(books, v).length) onCode(v);
            else if (results.length === 1) select(results[0]);
            else if (!results.length) setUnknown(v);
          }}
        >
          <Input
            label="Ou chercher : code, titre ou série"
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            value={manual}
            onChange={(e) => {
              setManual(e.target.value);
              setUnknown(null);
            }}
            className="flex-1"
          />
          <Button type="submit" variant="secondary" disabled={!manual.trim()}>
            OK
          </Button>
        </form>
        {results.length > 0 && !choices && (
          <ul aria-label="Livres trouvés" className="flex flex-col gap-1 rounded-card border border-line bg-surface p-2">
            {results.map((b) => (
              <li key={b.id}>
                <BookChoice book={b} onSelect={select} />
              </li>
            ))}
          </ul>
        )}
        {unknown && (
          <p role="status" className="text-sm text-danger">
            Aucun livre actif pour « {unknown} ».
          </p>
        )}
        {choices && (
          <div role="group" aria-label="Livres portant ce code" className="flex flex-col gap-1 rounded-card border border-line bg-surface p-2">
            <p className="px-1 text-sm font-semibold text-ink">Ce code correspond à {choices.length} livres : lequel ?</p>
            {choices.map((b) => (
              <BookChoice key={b.id} book={b} onSelect={select} />
            ))}
          </div>
        )}
      </div>

      {mode === "panier" && <BasketPanel cart={cart} setCart={setCart} byId={byId} />}
      {mode === "stock" && (current ? <StockCard book={current} /> : <EmptyState size="sm" title="Scannez un livre" description="Son stock, par origine, s'affiche ici." />)}
      {mode === "reception" && (current ? <ReceiptForm key={current.id} book={current} origins={origins} onDone={() => setCurrent(null)} /> : <EmptyState size="sm" title="Scannez un livre à réceptionner" />)}
    </div>
  );
}

/** Un livre à choisir (recherche ou code partagé) : couverture, titre et tome, auteur, prix. */
function BookChoice({ book: b, onSelect }: { readonly book: Book; readonly onSelect: (b: Book) => void }) {
  return (
    <button type="button" onClick={() => onSelect(b)} className="flex min-h-11 w-full items-center gap-3 rounded-control p-2 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus">
      <BookCover src={b.cover} title={b.title} size="sm" />
      <span className="flex min-w-0 flex-1 flex-col">
        <BookTitle title={b.title} series={b.series} volume={b.volume} />
        {b.author && <span className="truncate text-sm text-ink-muted">{b.author}</span>}
      </span>
      <span className="flex shrink-0 flex-col items-end text-sm tabular-nums">
        <span className="font-semibold text-ink">{euro(b.price)}</span>
        <span className="text-ink-muted">{b.stock} en stock</span>
      </span>
    </button>
  );
}

function BasketPanel({ cart, setCart, byId }: { readonly cart: { bookId: string; quantity: number }[]; readonly setCart: React.Dispatch<React.SetStateAction<{ bookId: string; quantity: number }[]>>; readonly byId: Map<string, Book> }) {
  const { call, busy } = useBookshopApi();
  const total = cart.reduce((a, l) => a + (byId.get(l.bookId)?.price ?? 0) * l.quantity, 0);
  const count = cart.reduce((a, l) => a + l.quantity, 0);
  if (!cart.length) return <EmptyState size="sm" title="Panier vide" description="Chaque livre scanné s'ajoute au panier ; envoyez-le ensuite à la caisse." />;
  return (
    <section className="flex flex-col gap-3" aria-label="Panier">
      <ul className="flex flex-col gap-1">
        {cart.map((l) => {
          const b = byId.get(l.bookId)!;
          const set = (q: number) => setCart((c) => (q <= 0 ? c.filter((x) => x.bookId !== l.bookId) : c.map((x) => (x.bookId === l.bookId ? { ...x, quantity: q } : x))));
          return (
            <li key={l.bookId} className="flex items-center gap-2 rounded-control border border-line bg-surface p-2">
              <span className="flex min-w-0 flex-1 flex-col">
                <BookTitle title={b.title} series={b.series} volume={b.volume} />
                <span className="text-sm text-ink-muted">
                  {euro(b.price)}
                  {b.stock < l.quantity ? " · stock insuffisant" : ""}
                </span>
              </span>
              <IconButton icon={Minus} size="sm" aria-label={`Un de moins : ${bookFullTitle(b)}`} onClick={() => set(l.quantity - 1)} />
              <span className="w-6 text-center tabular-nums">{l.quantity}</span>
              <IconButton icon={Plus} size="sm" aria-label={`Un de plus : ${bookFullTitle(b)}`} onClick={() => set(l.quantity + 1)} />
              <IconButton icon={Trash2} size="sm" aria-label={`Retirer ${bookFullTitle(b)}`} onClick={() => set(0)} />
            </li>
          );
        })}
      </ul>
      <p className="font-semibold text-ink">
        {count} livre{count > 1 ? "s" : ""} · {euro(total)}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={() => setCart([])}>
          Vider
        </Button>
        <Button
          variant="primary"
          className="flex-1"
          disabled={busy}
          onClick={async () => {
            if (await call("/api/bookshop/baskets", { method: "POST", json: { lines: cart } }, "Panier envoyé à la caisse")) setCart([]);
          }}
        >
          <Send aria-hidden="true" className="size-4" /> {busy ? "Envoi…" : "Envoyer à la caisse"}
        </Button>
      </div>
    </section>
  );
}

function StockCard({ book }: { readonly book: Book }) {
  return (
    <section className="flex flex-col gap-2 rounded-card border border-line bg-surface p-4" aria-label="Stock du livre">
      <BookTitle title={book.title} series={book.series} volume={book.volume} lines={2} className="font-display text-lg" />
      {book.author && <p className="text-sm text-ink-muted">{book.author}</p>}
      <p className="flex flex-wrap items-center gap-2">
        <span className="font-semibold tabular-nums text-ink">{euro(book.price)}</span>
        <StatusChip tone={book.stock > 0 ? "success" : "danger"}>{book.stock} en stock</StatusChip>
        {book.isPack && <StatusChip tone="info">Pack</StatusChip>}
      </p>
      {book.byOrigin.length > 0 && (
        <ul className="text-sm text-ink-muted">
          {book.byOrigin.map((o) => (
            <li key={o.originId}>
              {o.name} : {o.quantity}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ReceiptForm({ book, origins, onDone }: { readonly book: Book; readonly origins: { id: string; name: string }[]; readonly onDone: () => void }) {
  const { call, busy } = useBookshopApi();
  const [originId, setOriginId] = useState(origins[0]?.id ?? "");
  const [quantity, setQuantity] = useState("1");
  const q = Number(quantity);
  if (book.isPack) return <Alert tone="info">Un pack n&apos;a pas de stock propre : réceptionnez ses livres.</Alert>;
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4" aria-label="Réception">
      <BookTitle title={book.title} series={book.series} volume={book.volume} lines={2} />
      <Select label="Origine" value={originId} onChange={(e) => setOriginId(e.target.value)} options={origins.map((o) => ({ value: o.id, label: o.name }))} />
      <Input label="Quantité reçue" type="number" inputMode="numeric" min={1} value={quantity} onChange={(e) => setQuantity(e.target.value)} />
      <Button
        variant="primary"
        disabled={busy || !originId || !(Number.isInteger(q) && q > 0)}
        onClick={async () => {
          if (await call("/api/bookshop/receipts", { method: "POST", json: { bookId: book.id, originId, date: today(), quantity: q, unitCost: null, note: null } }, "Réception enregistrée")) onDone();
        }}
      >
        {busy ? "Enregistrement…" : "Réceptionner"}
      </Button>
    </section>
  );
}
