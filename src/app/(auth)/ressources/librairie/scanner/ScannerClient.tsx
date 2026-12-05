"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Camera, CameraOff, Minus, Plus, Send, Trash2, X } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-classes";
import EmptyState from "@/components/ui/EmptyState";
import FilterChip from "@/components/ui/FilterChip";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import { startBarcodeScanner } from "@/lib/barcode-scanner";
import BookCover from "@/components/bookshop/BookCover";
import BookTitle from "@/components/bookshop/BookTitle";
import type { BookshopBuyerAge, BookshopBuyerGender } from "@/generated/prisma/enums";
import { bookFullTitle, bookMatches, booksWithCode, BUYER_AGES, BUYER_AGE_LABEL, BUYER_GENDERS, BUYER_GENDER_LABEL } from "@/modules/bookshop/schemas";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

type Book = { id: string; code: string | null; title: string; series: string | null; volume: string | null; cover: string | null; author: string | null; price: number; isPack: boolean; stock: number; byOrigin: { originId: string; name: string; quantity: number }[] };
type Mode = "panier" | "stock" | "reception";
type Line = { bookId: string; quantity: number };
/** Profil de l'acheteur, sans nom : envoyé avec le panier, prérempli à l'encaissement. */
type Buyer = { gender: BookshopBuyerGender | null; age: BookshopBuyerAge | null; star: boolean | null };
const NO_BUYER: Buyer = { gender: null, age: null, star: null };
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

function buzz() {
  try {
    navigator.vibrate?.(60);
  } catch {
    // pas de vibreur
  }
}

/**
 * Scanner de la librairie (spec 097, lot 6) : pensé pour le téléphone de l'équipe. Plein écran
 * comme la caisse (son propre « Quitter ») ; sur ordinateur ou tablette, la recherche à gauche et
 * le panier, le stock ou la réception à droite. L'envoi du panier reste en bas de l'écran.
 */
export default function ScannerClient({ books, origins, exitHref }: { readonly books: Book[]; readonly origins: { id: string; name: string }[]; readonly exitHref: string }) {
  const [mode, setMode] = useState<Mode>("panier");
  const [camera, setCamera] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [current, setCurrent] = useState<Book | null>(null);
  const [unknown, setUnknown] = useState<string | null>(null);
  /** Code partagé par plusieurs livres (comme dans eLib) : on demande lequel. */
  const [choices, setChoices] = useState<Book[] | null>(null);
  const [cart, setCart] = useState<Line[]>([]);
  const [buyer, setBuyer] = useState<Buyer>(NO_BUYER);
  const clearBasket = useCallback(() => {
    setCart([]);
    setBuyer(NO_BUYER);
  }, []);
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
    <div className="fixed inset-0 z-50 flex flex-col bg-bg" data-k-bottom-bar>
      <header className="flex flex-wrap items-center gap-x-2 gap-y-2 border-b border-line bg-surface px-3 py-2">
        <Link href={exitHref} className={buttonClasses("ghost", "sm")}>
          <X aria-hidden="true" className="size-4" /> Quitter
        </Link>
        <h1 className="font-display text-lg font-semibold text-ink">Scanner</h1>
        <div className="w-full sm:ml-auto sm:w-80">
          <SegmentedControl<Mode>
            label="Mode"
            fullWidth
            size="sm"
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
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto md:grid md:grid-cols-2 md:overflow-hidden">
        <section className="flex flex-col gap-2 p-3 md:overflow-y-auto md:border-r md:border-line" aria-label="Scanner ou chercher">
          {camera && <video ref={videoRef} className="aspect-[4/3] max-h-[40dvh] w-full rounded-card bg-ink object-cover md:max-h-none" muted aria-label="Image de la caméra" />}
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
        </section>

        <div className="flex flex-col gap-3 p-3 md:overflow-y-auto">
          {mode === "panier" && <BasketPanel cart={cart} setCart={setCart} byId={byId} buyer={buyer} setBuyer={setBuyer} />}
          {mode === "stock" && (current ? <StockCard book={current} /> : <EmptyState size="sm" title="Scannez un livre" description="Son stock, par origine, s'affiche ici." />)}
          {mode === "reception" && (current ? <ReceiptForm key={current.id} book={current} origins={origins} onDone={() => setCurrent(null)} /> : <EmptyState size="sm" title="Scannez un livre à réceptionner" />)}
        </div>
      </div>

      {mode === "panier" && cart.length > 0 && (
        <SendBar
          cart={cart}
          byId={byId}
          buyer={buyer}
          onSent={clearBasket}
          onClear={clearBasket}
        />
      )}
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

function BasketPanel({
  cart,
  setCart,
  byId,
  buyer,
  setBuyer,
}: {
  readonly cart: Line[];
  readonly setCart: React.Dispatch<React.SetStateAction<Line[]>>;
  readonly byId: Map<string, Book>;
  readonly buyer: Buyer;
  readonly setBuyer: React.Dispatch<React.SetStateAction<Buyer>>;
}) {
  if (!cart.length) return <EmptyState size="sm" title="Panier vide" description="Chaque livre scanné s'ajoute au panier ; envoyez-le ensuite à la caisse." />;
  return (
    <section className="flex flex-col gap-4" aria-label="Panier">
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
      <BuyerFields buyer={buyer} setBuyer={setBuyer} />
    </section>
  );
}

/**
 * Profil de l'acheteur (facultatif, sans nom) : noté au téléphone, là où l'on voit l'acheteur,
 * il part avec le panier et préremplit l'encaissement — les statistiques de vente en dépendent.
 * Toucher une valeur déjà choisie la retire.
 */
function BuyerFields({ buyer, setBuyer }: { readonly buyer: Buyer; readonly setBuyer: React.Dispatch<React.SetStateAction<Buyer>> }) {
  const groups: { label: string; options: { label: string; pressed: boolean; toggle: () => void }[] }[] = [
    {
      label: "Genre",
      options: BUYER_GENDERS.map((g) => ({ label: BUYER_GENDER_LABEL[g], pressed: buyer.gender === g, toggle: () => setBuyer((b) => ({ ...b, gender: b.gender === g ? null : g })) })),
    },
    {
      label: "Âge",
      options: BUYER_AGES.map((a) => ({ label: BUYER_AGE_LABEL[a], pressed: buyer.age === a, toggle: () => setBuyer((b) => ({ ...b, age: b.age === a ? null : a })) })),
    },
    {
      label: "STAR",
      options: [true, false].map((v) => ({ label: v ? "STAR" : "Pas STAR", pressed: buyer.star === v, toggle: () => setBuyer((b) => ({ ...b, star: b.star === v ? null : v })) })),
    },
  ];
  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line bg-surface p-3">
      <legend className="px-1 font-semibold text-ink">Acheteur</legend>
      <p className="-mt-1 text-sm text-ink-muted">Facultatif, sans nom : pour les statistiques de vente.</p>
      {groups.map((g) => (
        <div key={g.label} role="group" aria-label={g.label} className="flex flex-col gap-1">
          <span className="text-sm font-semibold text-ink-muted">{g.label}</span>
          <div className="flex flex-wrap gap-2">
            {g.options.map((o) => (
              <FilterChip key={o.label} pressed={o.pressed} onClick={o.toggle}>
                {o.label}
              </FilterChip>
            ))}
          </div>
        </div>
      ))}
    </fieldset>
  );
}

/** Barre du bas : total et envoi à la caisse, toujours à portée de pouce. */
function SendBar({ cart, byId, buyer, onSent, onClear }: { readonly cart: Line[]; readonly byId: Map<string, Book>; readonly buyer: Buyer; readonly onSent: () => void; readonly onClear: () => void }) {
  const { call, busy } = useBookshopApi();
  const total = cart.reduce((a, l) => a + (byId.get(l.bookId)?.price ?? 0) * l.quantity, 0);
  const count = cart.reduce((a, l) => a + l.quantity, 0);
  return (
    <div className="flex items-center gap-3 border-t border-line bg-surface px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <p className="flex flex-col leading-tight">
        <span className="font-display text-xl font-semibold tabular-nums text-ink">{euro(total)}</span>
        <span className="text-sm text-ink-muted">
          {count} livre{count > 1 ? "s" : ""}
        </span>
      </p>
      <Button variant="ghost" size="sm" className="ml-auto" onClick={onClear}>
        Vider
      </Button>
      <Button
        variant="primary"
        className="flex-1 sm:flex-none"
        disabled={busy}
        onClick={async () => {
          const json = { lines: cart, buyerGender: buyer.gender, buyerAge: buyer.age, buyerStar: buyer.star };
          if (await call("/api/bookshop/baskets", { method: "POST", json }, "Panier envoyé à la caisse")) onSent();
        }}
      >
        <Send aria-hidden="true" className="size-4" /> {busy ? "Envoi…" : "Envoyer à la caisse"}
      </Button>
    </div>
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
