"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, LogOut, Minus, Plus, Smartphone, Trash2, UserRoundCog, X } from "lucide-react";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-classes";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import SearchInput from "@/components/ui/SearchInput";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import Textarea from "@/components/ui/Textarea";
import type { BookshopBasketView, BookshopSessionView } from "@/modules/bookshop";
import BookTitle from "@/components/bookshop/BookTitle";
import { useStoredView } from "@/components/bookshop/useStoredView";
import { bookFullTitle, bookMatches, booksWithCode, BUYER_AGES, BUYER_AGE_LABEL, BUYER_GENDERS, BUYER_GENDER_LABEL, PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/modules/bookshop/schemas";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

interface PosBook {
  id: string;
  code: string | null;
  title: string;
  series: string | null;
  volume: string | null;
  author: string | null;
  price: number;
  isPack: boolean;
  stock: number;
}
interface CartLine {
  bookId: string;
  quantity: number;
  discountPct: number;
}
type Method = (typeof PAYMENT_METHODS)[number];
/** Profil de l'acheteur noté au téléphone avec le panier : prérempli à l'encaissement. */
type Buyer = BookshopBasketView["buyer"];
const NO_BUYER: Buyer = { gender: null, age: null, star: null };
const hasBuyer = (b: Buyer) => b.gender !== null || b.age !== null || b.star !== null;
/** « Femme · Adulte · STAR » : résumé lisible du profil noté. */
const buyerSummary = (b: Buyer) =>
  [b.gender && BUYER_GENDER_LABEL[b.gender], b.age && BUYER_AGE_LABEL[b.age], b.star === null ? null : b.star ? "STAR" : "Pas STAR"].filter(Boolean).join(" · ");

const cents = (v: number) => Math.round(v * 100);
const lineCents = (b: PosBook, l: CartLine) => Math.round((cents(b.price) * l.quantity * (100 - l.discountPct)) / 100);
const parseAmount = (v: string) => {
  const n = Number(v.replace(",", ".").replace(/\s/g, ""));
  return Number.isFinite(n) ? n : Number.NaN;
};
const SEARCH_ID = "bookshop-pos-search";
const focusSearch = () => document.getElementById(SEARCH_ID)?.focus();

interface Props {
  readonly session: BookshopSessionView | null;
  readonly events: { id: string; title: string; date: string }[];
  /** Moments de service proposés (`momentChoices` : libellés déjà employés par l'église). */
  readonly moments: string[];
  readonly books: PosBook[];
  readonly seller: string;
  readonly exitHref: string;
  readonly salesHref: string;
  readonly canManage: boolean;
  readonly switchSeller: () => Promise<void>;
  /** Remise d'une réservation (lot 5) : panier prérempli, la vente la passe « Remise ». */
  readonly reservation?: { id: string; label: string; lines: { bookId: string; quantity: number }[] } | null;
}

/** Caisse plein écran (spec 097, lot 3) : douchette = saisie + Entrée ; F2 recherche, F9 encaisser, Échap vider. */
export default function PosClient(props: Props) {
  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-bg" data-k-bottom-bar>
      {/* Sur téléphone, le vendeur et « Changer de vendeur » tiennent une seconde ligne : le nom complet reste lisible (lot 8a). */}
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1 border-b border-line bg-surface px-3 py-2">
        <Link href={props.exitHref} className={buttonClasses("ghost", "sm")}>
          <X aria-hidden="true" className="size-4" /> Quitter
        </Link>
        <h1 className="font-display text-lg font-semibold text-ink">Caisse</h1>
        <div className="flex w-full items-center gap-2 sm:ml-auto sm:w-auto">
          <span className="min-w-0 flex-1 text-sm text-ink-muted">
            <span className="sr-only sm:not-sr-only">Vendeur : </span>
            <strong className="text-ink">{props.seller}</strong>
          </span>
          <form action={props.switchSeller} className="shrink-0">
            <Button type="submit" variant="secondary" size="sm">
              <UserRoundCog aria-hidden="true" className="size-4" /> Changer de vendeur
            </Button>
          </form>
        </div>
      </header>
      {props.session ? <Register {...props} session={props.session} /> : <OpenSession events={props.events} salesHref={props.salesHref} />}
    </div>
  );
}

function OpenSession({ events, salesHref }: { readonly events: Props["events"]; readonly salesHref: string }) {
  const { call, busy } = useBookshopApi();
  const [cash, setCash] = useState("");
  const [eventId, setEventId] = useState("");
  const amount = parseAmount(cash || "0");
  return (
    <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center gap-4 p-4">
      <h2 className="font-display text-xl font-semibold text-ink">Ouvrir la caisse</h2>
      <p className="text-sm text-ink-muted">Comptez le fond de caisse. Tous les bénévoles vendent ensuite dans cette session, chacun sous son compte.</p>
      <Input label="Fond de caisse (€)" inputMode="decimal" value={cash} onChange={(e) => setCash(e.target.value)} autoFocus />
      {events.length > 0 && (
        <Select label="Événement" value={eventId} onChange={(e) => setEventId(e.target.value)} placeholder="Aucun" options={events.map((e) => ({ value: e.id, label: `${e.title} — ${new Date(e.date).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short" })}` }))} />
      )}
      <Button variant="primary" disabled={busy || !(amount >= 0)} onClick={() => call("/api/bookshop/sessions", { method: "POST", json: { openingCash: amount, eventId: eventId || null } }, "Caisse ouverte")}>
        {busy ? "Ouverture…" : "Ouvrir la caisse"}
      </Button>
      <Link href={salesHref} className="text-sm text-brand-text underline">
        Voir les sessions et les ventes
      </Link>
    </div>
  );
}

function Register({ session, books, canManage, reservation, moments }: Props & { readonly session: BookshopSessionView }) {
  const { call, busy } = useBookshopApi();
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<CartLine[]>(() => (reservation ? reservation.lines.filter((l) => books.some((b) => b.id === l.bookId)).map((l) => ({ ...l, discountPct: 0 })) : []));
  const [reserved, setReserved] = useState(reservation ?? null);
  const [buyer, setBuyer] = useState<Buyer>(NO_BUYER);
  const [paying, setPaying] = useState(false);
  const [closing, setClosing] = useState(false);
  const [last, setLast] = useState<{ total: number; change: number } | null>(null);
  const [notFound, setNotFound] = useState<string | null>(null);
  /** Code partagé par plusieurs livres (comme dans eLib) : le vendeur choisit dans la liste. */
  const [ambiguous, setAmbiguous] = useState<number | null>(null);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);

  const matches = useMemo(() => {
    if (!q.trim()) return [];
    return books.filter((b) => bookMatches(b, q)).slice(0, 8);
  }, [books, q]);

  const add = useCallback((bookId: string) => {
    setCart((c) => (c.some((l) => l.bookId === bookId) ? c.map((l) => (l.bookId === bookId ? { ...l, quantity: l.quantity + 1 } : l)) : [...c, { bookId, quantity: 1, discountPct: 0 }]));
    setQ("");
    setNotFound(null);
    setAmbiguous(null);
    setLast(null);
    focusSearch();
  }, []);

  function submitSearch() {
    const exact = booksWithCode(books, q);
    if (exact.length > 1) {
      setAmbiguous(exact.length);
      return;
    }
    const pick = exact[0] ?? matches[0];
    if (pick) add(pick.id);
    else if (q.trim()) setNotFound(q.trim());
  }

  const total = cart.reduce((a, l) => a + lineCents(byId.get(l.bookId)!, l), 0);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (paying || closing) return;
      if (e.key === "F2") {
        e.preventDefault();
        focusSearch();
      } else if (e.key === "F9" && cart.length) {
        e.preventDefault();
        setPaying(true);
      } else if (e.key === "Escape" && !q) {
        setCart([]);
        setReserved(null);
        setBuyer(NO_BUYER);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart.length, paying, closing, q]);

  return (
    <div className="flex min-h-0 flex-1 flex-col md:flex-row">
      <section className="flex min-h-0 flex-col gap-3 border-line p-3 md:w-1/2 md:border-r" aria-label="Recherche">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submitSearch();
          }}
        >
          <SearchInput id={SEARCH_ID} aria-label="Scanner ou rechercher un livre (F2)" placeholder="Scanner ou rechercher (F2)…" value={q} onChange={(e) => {
              setQ(e.target.value);
              setAmbiguous(null);
            }} autoFocus autoComplete="off" />
        </form>
        {notFound && <p className="text-sm text-danger">Aucun livre pour « {notFound} ».</p>}
        {ambiguous && (
          <p role="status" className="text-sm font-semibold text-ink">
            Ce code correspond à {ambiguous} livres : choisissez lequel ajouter.
          </p>
        )}
        <ul className="flex min-h-0 flex-col gap-1 overflow-y-auto">
          {matches.map((b) => (
            <li key={b.id}>
              <button type="button" onClick={() => add(b.id)} className="flex min-h-11 w-full items-center gap-3 rounded-control p-2 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus">
                <span className="flex min-w-0 flex-1 flex-col">
                  <BookTitle title={b.title} series={b.series} volume={b.volume} />
                  <span className="text-sm text-ink-muted">{[b.author, b.code].filter(Boolean).join(" · ")}</span>
                </span>
                {b.isPack && <StatusChip tone="info">Pack</StatusChip>}
                <span className="text-sm text-ink-muted">{b.stock} en stock</span>
                <span className="font-semibold tabular-nums text-ink">{euro(b.price)}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="mt-auto hidden flex-col gap-1 text-sm text-ink-muted md:flex">
          <span>
            Session ouverte le {new Date(session.openedAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}
            {session.event ? ` — ${session.event.title}` : ""} · {session.sales} vente{session.sales > 1 ? "s" : ""} · {euro(session.revenue)}
          </span>
          <span>F2 recherche · F9 encaisser · Échap vider le panier</span>
        </div>
      </section>

      <section className="flex min-h-0 flex-1 flex-col gap-3 p-3" aria-label="Panier">
        <PhoneBaskets
          byId={byId}
          onTake={(lines, from) => {
            // Le profil noté au téléphone préremplit l'encaissement (le dernier panier pris l'emporte).
            if (hasBuyer(from)) setBuyer(from);
            setCart((c) => {
              const next = [...c];
              for (const l of lines) {
                if (!byId.has(l.bookId)) continue;
                const i = next.findIndex((x) => x.bookId === l.bookId);
                if (i >= 0) next[i] = { ...next[i], quantity: next[i].quantity + l.quantity };
                else next.push({ ...l, discountPct: 0 });
              }
              return next;
            });
            setLast(null);
          }}
        />
        {reserved && (
          <div className="flex items-center gap-2 rounded-control bg-info-soft p-2 text-info">
            <span className="flex-1">Remise de la réservation de {reserved.label}</span>
            <Button variant="ghost" size="sm" onClick={() => setReserved(null)}>
              Détacher
            </Button>
          </div>
        )}
        {hasBuyer(buyer) && cart.length > 0 && (
          <div className="flex items-center gap-2 rounded-control bg-surface-sunken p-2 text-sm text-ink">
            <span className="flex-1">Acheteur noté au téléphone : {buyerSummary(buyer)}</span>
            <Button variant="ghost" size="sm" onClick={() => setBuyer(NO_BUYER)}>
              Effacer
            </Button>
          </div>
        )}
        {last && (
          <p role="status" className="rounded-control bg-success-soft p-2 text-success">
            Vente enregistrée : {euro(last.total)}
            {last.change > 0 ? ` — rendre ${euro(last.change)}` : ""}
          </p>
        )}
        {cart.length === 0 ? (
          <EmptyState icon={BookOpen} size="sm" title="Panier vide" description="Scannez un livre ou cherchez-le par son titre." />
        ) : (
          <ul className="flex min-h-0 flex-col divide-y divide-line overflow-y-auto">
            {cart.map((l) => {
              const b = byId.get(l.bookId)!;
              const set = (patch: Partial<CartLine>) => setCart((c) => c.map((x) => (x.bookId === l.bookId ? { ...x, ...patch } : x)));
              return (
                <li key={l.bookId} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="flex min-w-40 flex-1 flex-col">
                    <BookTitle title={b.title} series={b.series} volume={b.volume} />
                    <span className={`text-sm ${l.quantity > b.stock ? "text-danger" : "text-ink-muted"}`}>
                      {euro(b.price)} · {b.stock} en stock
                    </span>
                  </span>
                  <IconButton icon={Minus} aria-label={`Un de moins : ${bookFullTitle(b)}`} size="sm" onClick={() => (l.quantity > 1 ? set({ quantity: l.quantity - 1 }) : setCart((c) => c.filter((x) => x.bookId !== l.bookId)))} />
                  <span className="w-8 text-center tabular-nums text-ink">{l.quantity}</span>
                  <IconButton icon={Plus} aria-label={`Un de plus : ${bookFullTitle(b)}`} size="sm" onClick={() => set({ quantity: l.quantity + 1 })} />
                  <Input label={`Remise en % pour ${bookFullTitle(b)}`} hideLabel placeholder="Remise %" inputMode="numeric" className="w-24" value={l.discountPct ? String(l.discountPct) : ""} onChange={(e) => set({ discountPct: Math.min(100, Math.max(0, Number(e.target.value.replace(/\D/g, "")) || 0)) })} />
                  <span className="w-20 text-right font-semibold tabular-nums text-ink">{euro(lineCents(b, l) / 100)}</span>
                  <IconButton icon={Trash2} aria-label={`Retirer ${bookFullTitle(b)}`} size="sm" onClick={() => setCart((c) => c.filter((x) => x.bookId !== l.bookId))} />
                </li>
              );
            })}
          </ul>
        )}
        <div className="mt-auto flex flex-col gap-2 border-t border-line pt-3">
          <div className="flex items-baseline justify-between">
            <span className="text-ink-muted">Total</span>
            <span className="font-display text-3xl font-semibold tabular-nums text-ink">{euro(total / 100)}</span>
          </div>
          <Button variant="primary" disabled={!cart.length} onClick={() => setPaying(true)}>
            Encaisser (F9)
          </Button>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="ghost"
              size="sm"
              disabled={!cart.length}
              onClick={() => {
                setCart([]);
                setReserved(null);
                setBuyer(NO_BUYER);
              }}
            >
              Vider le panier
            </Button>
            <Button variant="secondary" size="sm" className="ml-auto" onClick={() => setClosing(true)} disabled={cart.length > 0}>
              <LogOut aria-hidden="true" className="size-4" /> Clôturer la caisse
            </Button>
          </div>
        </div>
      </section>

      {paying && (
        <PayModal
          total={total}
          buyer={buyer}
          moments={moments}
          busy={busy}
          onClose={() => {
            setPaying(false);
            focusSearch();
          }}
          onPay={async (payload, change) => {
            const ok = await call("/api/bookshop/sales", { method: "POST", json: { ...payload, lines: cart, reservationId: reserved?.id ?? null } });
            if (ok) {
              setLast({ total: total / 100, change });
              setCart([]);
              setReserved(null);
              setBuyer(NO_BUYER);
              setPaying(false);
              setTimeout(() => focusSearch(), 0);
            }
            return !!ok;
          }}
        />
      )}
      {closing && <CloseModal session={session} canManage={canManage} onClose={() => setClosing(false)} />}
    </div>
  );
}

function PayModal({
  total,
  buyer,
  moments,
  busy,
  onClose,
  onPay,
}: {
  readonly total: number;
  readonly buyer: Buyer;
  readonly moments: string[];
  readonly busy: boolean;
  readonly onClose: () => void;
  readonly onPay: (payload: Record<string, unknown>, change: number) => Promise<boolean>;
}) {
  // Une clé par tentative d'encaissement : un double envoi n'enregistre qu'une vente.
  const [key] = useState(() => crypto.randomUUID());
  const [rows, setRows] = useState<{ method: Method; amount: string }[]>([{ method: "CASH", amount: (total / 100).toFixed(2) }]);
  const [received, setReceived] = useState("");
  const [gender, setGender] = useState<string>(buyer.gender ?? "");
  const [age, setAge] = useState<string>(buyer.age ?? "");
  const [star, setStar] = useState(buyer.star === null ? "" : buyer.star ? "yes" : "no");
  // Moment de service mémorisé par appareil, comme dans eLib (lot 8b).
  const [moment, setMoment] = useStoredView("koinonia-bookshop-moment", moments, moments[0]);
  const [note, setNote] = useState("");
  const paid = rows.reduce((a, r) => a + cents(parseAmount(r.amount) || 0), 0);
  const cashCents = rows.filter((r) => r.method === "CASH").reduce((a, r) => a + cents(parseAmount(r.amount) || 0), 0);
  const change = received ? Math.max(0, cents(parseAmount(received) || 0) - cashCents) : 0;
  const ok = paid === total && rows.every((r) => parseAmount(r.amount) > 0);
  return (
    <Modal open onClose={onClose} title={`Encaisser ${euro(total / 100)}`} size="lg">
      <form
        className="flex flex-col gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!ok) return;
          await onPay(
            {
              idempotencyKey: key,
              payments: rows.map((r) => ({ method: r.method, amount: parseAmount(r.amount) })),
              buyerGender: gender || null,
              buyerAge: age || null,
              buyerStar: star === "" ? null : star === "yes",
              moment,
              note: note || null,
            },
            change / 100
          );
        }}
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 font-semibold text-ink">Règlement</legend>
          {rows.map((r, i) => (
            <div key={i} className="flex items-end gap-2">
              <Select label="Moyen" hideLabel={i > 0} value={r.method} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, method: e.target.value as Method } : y)))} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} className="flex-1" />
              <Input label="Montant (€)" hideLabel={i > 0} inputMode="decimal" value={r.amount} onChange={(e) => setRows((x) => x.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))} className="w-32" />
              {rows.length > 1 && <IconButton icon={Trash2} aria-label="Retirer ce règlement" onClick={() => setRows((x) => x.filter((_, j) => j !== i))} />}
            </div>
          ))}
          {rows.length < 6 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setRows((x) => [...x, { method: "CARD", amount: Math.max(0, (total - paid) / 100).toFixed(2) }])}
            >
              Ajouter un moyen de paiement
            </Button>
          )}
          {paid !== total && <p className="text-sm text-danger">Les règlements font {euro(paid / 100)} pour un total de {euro(total / 100)}.</p>}
        </fieldset>
        {cashCents > 0 && (
          <div className="flex items-end gap-3">
            <Input label="Espèces reçues (€)" inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value)} className="w-40" />
            {change > 0 && <span className="pb-2 font-semibold text-ink">À rendre : {euro(change / 100)}</span>}
          </div>
        )}
        <div className="md:w-72">
          <Select
            label="Moment de service"
            value={moment}
            onChange={(e) => setMoment(e.target.value)}
            options={moments.map((m) => ({ value: m, label: m }))}
          />
        </div>
        <fieldset className="grid gap-3 md:grid-cols-3">
          <legend className="mb-1 font-semibold text-ink">Acheteur (facultatif, sans nom, pour les statistiques)</legend>
          <Select label="Genre" value={gender} onChange={(e) => setGender(e.target.value)} placeholder="Non renseigné" options={BUYER_GENDERS.map((g) => ({ value: g, label: BUYER_GENDER_LABEL[g] }))} />
          <Select label="Âge" value={age} onChange={(e) => setAge(e.target.value)} placeholder="Non renseigné" options={BUYER_AGES.map((a) => ({ value: a, label: BUYER_AGE_LABEL[a] }))} />
          <Select
            label="STAR"
            value={star}
            onChange={(e) => setStar(e.target.value)}
            placeholder="Non renseigné"
            options={[
              { value: "yes", label: "STAR" },
              { value: "no", label: "Pas STAR" },
            ]}
          />
        </fieldset>
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Retour au panier
          </Button>
          <Button type="submit" variant="primary" disabled={busy || !ok}>
            {busy ? "Enregistrement…" : "Valider la vente"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}

function CloseModal({ session, onClose }: { readonly session: BookshopSessionView; readonly canManage: boolean; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [counted, setCounted] = useState("");
  const [reason, setReason] = useState("");
  const amount = parseAmount(counted);
  const gap = counted ? (cents(amount) - cents(session.cashNow)) / 100 : 0;
  return (
    <Modal open onClose={onClose} title="Clôturer la caisse">
      <div className="flex flex-col gap-4">
        <dl className="grid grid-cols-2 gap-1 text-sm">
          <dt className="text-ink-muted">Fond de caisse</dt>
          <dd className="text-right tabular-nums text-ink">{euro(session.openingCash)}</dd>
          {PAYMENT_METHODS.filter((m) => session.byMethod[m]).map((m) => (
            <div key={m} className="contents">
              <dt className="text-ink-muted">{PAYMENT_METHOD_LABEL[m]}</dt>
              <dd className="text-right tabular-nums text-ink">{euro(session.byMethod[m])}</dd>
            </div>
          ))}
          <dt className="font-semibold text-ink">Espèces attendues</dt>
          <dd className="text-right font-semibold tabular-nums text-ink">{euro(session.cashNow)}</dd>
        </dl>
        <Input label="Espèces comptées (€)" inputMode="decimal" value={counted} onChange={(e) => setCounted(e.target.value)} autoFocus />
        {counted && gap !== 0 && (
          <>
            <p className="text-sm text-warning">
              Écart de {gap > 0 ? "+" : ""}
              {euro(gap)}
            </p>
            <Textarea label="Motif de l'écart" value={reason} onChange={(e) => setReason(e.target.value)} rows={2} required />
          </>
        )}
        <p className="text-sm text-ink-muted">Un responsable validera ensuite la journée depuis l&apos;écran Ventes.</p>
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy || !counted || !(amount >= 0) || (gap !== 0 && !reason.trim())}
            onClick={async () => {
              if (await call(`/api/bookshop/sessions/${session.id}/close`, { method: "POST", json: { countedCash: amount, reason: reason || null } }, "Caisse clôturée")) onClose();
            }}
          >
            {busy ? "Clôture…" : "Clôturer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

/**
 * Paniers envoyés du téléphone (spec 097, lot 6) : interrogés toutes les 3 s ; « Prendre » les
 * ajoute au panier de la caisse (une seule caisse peut prendre un panier).
 */
function PhoneBaskets({ byId, onTake }: { readonly byId: Map<string, { title: string; volume: string | null }>; readonly onTake: (lines: { bookId: string; quantity: number }[], buyer: Buyer) => void }) {
  const { call, busy } = useBookshopApi();
  const [baskets, setBaskets] = useState<BookshopBasketView[]>([]);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/bookshop/baskets", { cache: "no-store" });
        if (res.ok && alive) setBaskets(await res.json());
      } catch {
        // hors connexion : on réessaie au prochain tour
      }
    };
    void load();
    const timer = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (!baskets.length) return null;
  return (
    <ul className="flex flex-col gap-1" aria-label="Paniers du téléphone">
      {baskets.map((b) => (
        <li key={b.id} className="flex items-center gap-2 rounded-control bg-info-soft p-2 text-info">
          <Smartphone aria-hidden="true" className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate" title={b.lines.map((l) => byId.get(l.bookId)).flatMap((x) => (x ? [bookFullTitle(x)] : [])).join(", ")}>
            Panier de {b.by} : {b.count} livre{b.count > 1 ? "s" : ""}
            {hasBuyer(b.buyer) ? ` — ${buyerSummary(b.buyer)}` : ""}
          </span>
          <Button
            variant="secondary"
            size="sm"
            disabled={busy}
            onClick={async () => {
              const res = await call<{ lines: { bookId: string; quantity: number }[]; buyer: Buyer }>(`/api/bookshop/baskets/${b.id}/take`, { method: "POST" });
              setBaskets((x) => x.filter((y) => y.id !== b.id));
              if (res) onTake(res.lines, res.buyer ?? NO_BUYER);
            }}
          >
            Prendre
          </Button>
        </li>
      ))}
    </ul>
  );
}

