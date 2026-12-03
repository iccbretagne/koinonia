"use client";

import { useMemo, useState } from "react";
import { BookOpen, Minus, Plus, Trash2 } from "lucide-react";
import TurnstileWidget from "@/components/TurnstileWidget";
import { Alert, Button, Checkbox, EmptyState, IconButton, Input, SearchInput, StatusChip, Textarea } from "@/components/ui";
import type { BookshopStorefrontView } from "@/modules/bookshop";

type Book = BookshopStorefrontView["books"][number];
const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const MAX_BOOKS = 20;

export default function StorefrontClient({ preview = false, churchSlug, churchName, books, siteKey, retentionDays }: { readonly preview?: boolean; readonly churchSlug: string; readonly churchName: string; readonly books: Book[]; readonly siteKey: string | null; readonly retentionDays: number }) {
  const [q, setQ] = useState("");
  const [cart, setCart] = useState<{ bookId: string; quantity: number }[]>([]);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [consent, setConsent] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [reset, setReset] = useState(0);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);

  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const shown = useMemo(() => {
    const n = q.trim().toLowerCase();
    return n ? books.filter((b) => b.title.toLowerCase().includes(n) || (b.author ?? "").toLowerCase().includes(n) || (b.category ?? "").toLowerCase().includes(n)) : books;
  }, [books, q]);
  const count = cart.reduce((a, l) => a + l.quantity, 0);
  const total = cart.reduce((a, l) => a + (byId.get(l.bookId)?.price ?? 0) * l.quantity, 0);
  const add = (id: string) => setCart((c) => (c.some((l) => l.bookId === id) ? c.map((l) => (l.bookId === id ? { ...l, quantity: Math.min(MAX_BOOKS, l.quantity + 1) } : l)) : [...c, { bookId: id, quantity: 1 }]));
  const ready = count > 0 && count <= MAX_BOOKS && name.trim() && email.trim() && consent && token && state !== "sending";

  if (state === "done") {
    return (
      <Alert tone="success" title="Réservation envoyée">
        La librairie de {churchName} a bien reçu votre réservation ; un email de confirmation vous a été envoyé. Vous serez prévenu(e) dès qu&apos;elle sera disponible.
      </Alert>
    );
  }

  async function submit() {
    setState("sending");
    setError(null);
    try {
      const res = await fetch(`/api/bookshop/public/${encodeURIComponent(churchSlug)}/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ customerName: name, email, phone: phone || null, note: note || null, lines: cart, consent: true, turnstileToken: token }),
      });
      if (res.ok) {
        setState("done");
        return;
      }
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      setError(body.error ?? "La réservation n'a pas abouti. Réessayez dans un instant.");
    } catch {
      setError("Connexion impossible. Réessayez dans un instant.");
    }
    setState("error");
    setToken(null);
    setReset((n) => n + 1);
  }

  return (
    <div className="flex flex-col gap-6">
      <SearchInput aria-label="Rechercher un livre" placeholder="Rechercher un titre, un auteur…" value={q} onChange={(e) => setQ(e.target.value)} />
      {shown.length === 0 ? (
        <EmptyState icon={BookOpen} size="sm" title="Aucun livre trouvé" />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {shown.map((b) => (
            <li key={b.id} className="flex gap-3 rounded-card border border-line bg-surface p-3">
              {b.hasCover ? (
                // eslint-disable-next-line @next/next/no-img-element -- couverture servie par l'API publique, dimensions variables
                <img src={`/api/bookshop/public/${encodeURIComponent(churchSlug)}/covers/${b.id}`} alt="" className="h-24 w-16 shrink-0 rounded-control object-cover" loading="lazy" />
              ) : (
                <div className="flex h-24 w-16 shrink-0 items-center justify-center rounded-control bg-surface-sunken" aria-hidden="true">
                  <BookOpen className="size-6 text-ink-subtle" />
                </div>
              )}
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="font-semibold text-ink">{b.title}</span>
                {b.author && <span className="text-sm text-ink-muted">{b.author}</span>}
                <span className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold tabular-nums text-ink">{euro(b.price)}</span>
                  <StatusChip tone={b.available ? "success" : "neutral"}>{b.available ? "Disponible" : "Sur commande"}</StatusChip>
                </span>
                {!preview && (
                  <Button variant="secondary" size="sm" className="mt-auto self-start" onClick={() => add(b.id)} disabled={count >= MAX_BOOKS}>
                    <Plus aria-hidden="true" className="size-4" /> Réserver
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {!preview && (
      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4" aria-labelledby="reservation-title">
        <h2 id="reservation-title" className="font-display text-lg font-semibold text-ink">
          Ma réservation {count > 0 ? `(${count} livre${count > 1 ? "s" : ""}, ${euro(total)})` : ""}
        </h2>
        {cart.length === 0 ? (
          <p className="text-sm text-ink-muted">Choisissez des livres ci-dessus. Le paiement se fait au retrait, à la librairie.</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {cart.map((l) => (
              <li key={l.bookId} className="flex items-center gap-2">
                <span className="flex-1 text-ink">{byId.get(l.bookId)?.title}</span>
                <IconButton icon={Minus} size="sm" aria-label="Un de moins" onClick={() => setCart((c) => c.map((x) => (x.bookId === l.bookId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))} />
                <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                <IconButton icon={Plus} size="sm" aria-label="Un de plus" disabled={count >= MAX_BOOKS} onClick={() => add(l.bookId)} />
                <IconButton icon={Trash2} size="sm" aria-label="Retirer" onClick={() => setCart((c) => c.filter((x) => x.bookId !== l.bookId))} />
              </li>
            ))}
          </ul>
        )}
        <Input label="Nom et prénom" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Email" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required hint="Pour vous prévenir quand c'est prêt" />
          <Input label="Téléphone (facultatif)" type="tel" autoComplete="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
        </div>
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
          {state === "sending" ? "Envoi…" : "Envoyer ma réservation"}
        </Button>
      </section>
      )}
    </div>
  );
}
