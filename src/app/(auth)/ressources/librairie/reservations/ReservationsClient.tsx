"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Copy, ExternalLink, Minus, Plus, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmModal from "@/components/ui/ConfirmModal";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Menu from "@/components/ui/Menu";
import Modal from "@/components/ui/Modal";
import SearchInput from "@/components/ui/SearchInput";
import SegmentedControl from "@/components/ui/SegmentedControl";
import StatusChip from "@/components/ui/StatusChip";
import Switch from "@/components/ui/Switch";
import Textarea from "@/components/ui/Textarea";
import { useToast } from "@/components/ui/Toast";
import { paths } from "@/lib/paths";
import type { BookshopReservationView } from "@/modules/bookshop";
import BookTitle from "@/components/bookshop/BookTitle";
import { bookFullTitle, bookMatches, RESERVATION_SOURCE_LABEL, RESERVATION_STATUS_LABEL } from "@/modules/bookshop/schemas";
import { useBookshopWritable, WriteGate } from "../_components/BookshopMode";
import { useBookshopApi } from "../_components/useBookshopApi";
import { isValidPhone } from "@/lib/phone";
import PhoneInput from "@/components/ui/PhoneInput";

type Book = { id: string; title: string; series: string | null; volume: string | null; author: string | null; code: string | null };
type Storefront = { storefrontEnabled: boolean; storefrontIntro: string | null; path: string } | null;
type Filter = "OPEN" | "PENDING" | "READY" | "SERVED" | "CANCELLED";

const TONE = { PENDING: "warning", READY: "info", SERVED: "success", CANCELLED: "neutral" } as const;
const fmt = (iso: string) => new Date(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short" });

export default function ReservationsClient({ reservations, status, books, storefront }: { readonly reservations: BookshopReservationView[]; readonly status: string | null; readonly books: Book[]; readonly storefront: Storefront }) {
  const router = useRouter();
  const pathname = usePathname();
  const { call, busy } = useBookshopApi();
  const [creating, setCreating] = useState(false);
  const [cancelling, setCancelling] = useState<BookshopReservationView | null>(null);
  const filter = (status ?? "OPEN") as Filter;
  const writable = useBookshopWritable();
  const patch = (r: BookshopReservationView, json: object, success: string) => call(`/api/bookshop/reservations/${r.id}`, { method: "PATCH", json }, success);

  return (
    <div className="flex flex-col gap-6">
      {storefront && <StorefrontBlock storefront={storefront} />}

      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl<Filter>
          label="État"
          value={filter}
          onChange={(v) => router.push(v === "OPEN" ? pathname : `${pathname}?status=${v}`)}
          options={[
            { value: "OPEN", label: "À traiter" },
            { value: "PENDING", label: "En attente" },
            { value: "READY", label: "Disponibles" },
            { value: "SERVED", label: "Remises" },
            { value: "CANCELLED", label: "Annulées" },
          ]}
        />
        <div className="md:ml-auto">
          <WriteGate>
            <Button variant="primary" onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" className="size-4" /> Nouvelle réservation
            </Button>
          </WriteGate>
        </div>
      </div>

      <DataTable
        data={reservations}
        columns={[
          {
            header: "Client",
            primary: true,
            accessor: (r) => (
              <span className="flex flex-col">
                <span className="font-semibold text-ink">{r.customerName}</span>
                <span className="text-sm text-ink-muted">{[r.phone, r.email].filter(Boolean).join(" · ")}</span>
              </span>
            ),
          },
          {
            header: "Livres",
            accessor: (r) =>
              // Réservation reprise d'eLib sans livre désigné : le titre noté tient lieu de ligne.
              r.lines.length === 0 ? (
                <span className="text-sm italic text-ink-muted">{r.note ?? "—"}</span>
              ) : (
              <ul className="flex flex-col gap-0.5">
                {r.lines.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center gap-1 text-sm">
                    <span className="text-ink">
                      {l.title}
                      {l.quantity > 1 ? ` × ${l.quantity}` : ""}
                    </span>
                    {r.status !== "SERVED" && r.status !== "CANCELLED" && l.inStock === false && <StatusChip tone="warning">À commander</StatusChip>}
                  </li>
                ))}
              </ul>
              ),
          },
          { header: "État", accessor: (r) => <StatusChip tone={TONE[r.status]}>{RESERVATION_STATUS_LABEL[r.status]}</StatusChip> },
          { header: "Reçue", hideOnMobile: true, accessor: (r) => `${fmt(r.createdAt)} · ${RESERVATION_SOURCE_LABEL[r.source]}` },
        ]}
        actions={(r) =>
          writable && (r.status === "PENDING" || r.status === "READY") ? (
            <Menu
              label={`Actions pour la réservation de ${r.customerName}`}
              size="sm"
              items={[
                { label: "Remettre à la caisse", href: paths.bookshop.caisse({ reservation: r.id }) },
                r.status === "PENDING"
                  ? { label: r.email ? "Disponible — prévenir par email" : "Marquer disponible (appeler)", onSelect: () => void patch(r, { status: "READY" }, r.email ? "Client prévenu" : "Marquée disponible") }
                  : { label: "Repasser en attente", onSelect: () => void patch(r, { status: "PENDING" }, "Repassée en attente") },
                { label: "Annuler", tone: "danger", onSelect: () => setCancelling(r) },
              ]}
            />
          ) : null
        }
        emptyState={<EmptyState size="sm" title="Aucune réservation" description="Les réservations prises au comptoir ou sur la vitrine apparaissent ici." />}
      />

      {creating && <CreateModal books={books} onClose={() => setCreating(false)} />}
      <ConfirmModal
        open={!!cancelling}
        title="Annuler la réservation"
        message="La réservation sera close ; le client n'est pas prévenu automatiquement."
        variant="danger"
        confirmLabel="Annuler la réservation"
        cancelLabel="Retour"
        confirming={busy}
        onCancel={() => setCancelling(null)}
        onConfirm={async () => {
          if (cancelling && (await patch(cancelling, { status: "CANCELLED" }, "Réservation annulée"))) setCancelling(null);
        }}
      />
    </div>
  );
}

function CreateModal({ books, onClose }: { readonly books: Book[]; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [q, setQ] = useState("");
  const [lines, setLines] = useState<{ bookId: string; quantity: number }[]>([]);
  const byId = useMemo(() => new Map(books.map((b) => [b.id, b])), [books]);
  const matches = useMemo(() => {
    if (!q.trim()) return [];
    return books.filter((b) => bookMatches(b, q)).slice(0, 6);
  }, [books, q]);
  const add = (bookId: string) => {
    setLines((ls) => (ls.some((l) => l.bookId === bookId) ? ls.map((l) => (l.bookId === bookId ? { ...l, quantity: l.quantity + 1 } : l)) : [...ls, { bookId, quantity: 1 }]));
    setQ("");
  };
  const ok = name.trim() && (email.trim() || phone.trim()) && (!phone.trim() || isValidPhone(phone)) && lines.length > 0;
  return (
    <Modal open onClose={onClose} title="Nouvelle réservation" size="lg">
      <div className="flex flex-col gap-4">
        <Input label="Nom du client" value={name} onChange={(e) => setName(e.target.value)} required />
        <div className="grid gap-4 md:grid-cols-2">
          <PhoneInput label="Téléphone" value={phone} onChange={(e) => setPhone(e.target.value)} />
          <Input label="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} hint="Pour le prévenir automatiquement" />
        </div>
        <div className="flex flex-col gap-2">
          <SearchInput aria-label="Ajouter un livre" placeholder="Ajouter un livre (titre, série, auteur, code)…" value={q} onChange={(e) => setQ(e.target.value)} />
          {matches.length > 0 && (
            <ul className="flex flex-col rounded-control border border-line">
              {matches.map((b) => (
                <li key={b.id}>
                  <button type="button" className="flex min-h-11 w-full flex-col p-2 text-left hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus" onClick={() => add(b.id)}>
                    <BookTitle title={b.title} series={b.series} volume={b.volume} />
                    {b.author && <span className="text-sm text-ink-muted">{b.author}</span>}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <ul className="flex flex-col gap-1">
            {lines.map((l) => (
              <li key={l.bookId} className="flex items-center gap-2">
                <span className="min-w-0 flex-1 text-ink">{byId.has(l.bookId) && bookFullTitle(byId.get(l.bookId)!)}</span>
                <IconButton icon={Minus} size="sm" aria-label="Un de moins" onClick={() => setLines((ls) => ls.map((x) => (x.bookId === l.bookId ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x)))} />
                <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                <IconButton icon={Plus} size="sm" aria-label="Un de plus" onClick={() => setLines((ls) => ls.map((x) => (x.bookId === l.bookId ? { ...x, quantity: Math.min(20, x.quantity + 1) } : x)))} />
                <IconButton icon={Trash2} size="sm" aria-label="Retirer" onClick={() => setLines((ls) => ls.filter((x) => x.bookId !== l.bookId))} />
              </li>
            ))}
          </ul>
        </div>
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy || !ok}
            onClick={async () => {
              if (await call("/api/bookshop/reservations", { method: "POST", json: { customerName: name, email: email || null, phone: phone || null, note: note || null, lines } }, "Réservation enregistrée")) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function StorefrontBlock({ storefront }: { readonly storefront: NonNullable<Storefront> }) {
  const { call, busy } = useBookshopApi();
  const toast = useToast();
  const [enabled, setEnabled] = useState(storefront.storefrontEnabled);
  const [intro, setIntro] = useState(storefront.storefrontIntro ?? "");
  const writable = useBookshopWritable();
  const dirty = enabled !== storefront.storefrontEnabled || intro !== (storefront.storefrontIntro ?? "");
  return (
    <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4" aria-labelledby="storefront-title">
      <h2 id="storefront-title" className="font-display text-lg font-semibold text-ink">
        Vitrine publique
      </h2>
      <Switch checked={enabled} onChange={setEnabled} disabled={!writable} label="Vitrine en ligne" description="Le catalogue actif est visible sans connexion, avec « disponible » ou « sur commande » (jamais de quantité), et chacun peut réserver." />
      <Textarea label="Texte d'accueil" value={intro} onChange={(e) => setIntro(e.target.value)} readOnly={!writable} rows={2} hint="Horaires, lieu de retrait…" />
      <div className="flex flex-wrap items-center gap-2">
        <code className="rounded-control bg-surface-sunken px-2 py-1 text-sm text-ink">{storefront.path}</code>
        <Button
          variant="ghost"
          size="sm"
          onClick={async () => {
            await navigator.clipboard.writeText(`${window.location.origin}${storefront.path}`);
            toast.success("Adresse copiée");
          }}
        >
          <Copy aria-hidden="true" className="size-4" /> Copier l&apos;adresse
        </Button>
        <a href={storefront.path} target="_blank" rel="noopener" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-text hover:underline">
          <ExternalLink aria-hidden="true" className="size-4" /> Ouvrir la vitrine
        </a>
        <WriteGate quiet>
          <Button variant="primary" size="sm" className="ml-auto" disabled={busy || !dirty} onClick={() => call("/api/bookshop/settings", { method: "PUT", json: { storefrontEnabled: enabled, storefrontIntro: intro || null } }, "Vitrine enregistrée")}>
            Enregistrer
          </Button>
        </WriteGate>
      </div>
    </section>
  );
}
