"use client";

import { useEffect, useMemo, useState } from "react";
import { Minus, Plus, Trash2 } from "lucide-react";
import Alert from "@/components/ui/Alert";
import Button from "@/components/ui/Button";
import ConfirmModal from "@/components/ui/ConfirmModal";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import Textarea from "@/components/ui/Textarea";
import type { BookshopClientOrderView, BookshopSharedCatalogView } from "@/modules/bookshop";
import BookTitle from "@/components/bookshop/BookTitle";
import { AVAILABILITY_LABEL, bookFullTitle, ORDER_CANCELLABLE } from "@/modules/bookshop/schemas";
import { WriteGate } from "../_components/BookshopMode";
import { euro, useBookshopApi } from "../_components/useBookshopApi";
import { OrderStatusChip } from "./OrdersClient";
import PhoneInput from "@/components/ui/PhoneInput";
import { isValidPhone } from "@/lib/phone";

type Supplier = { id: string; name: string };
type Bag = { fullName: string; phone: string; lines: { bookId: string; quantity: number }[] };
const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "—");

/** Côté église invitée : catalogues partagés, composition par sachets, suivi. */
export default function ClientOrders({ suppliers, orders }: { readonly suppliers: Supplier[]; readonly orders: BookshopClientOrderView[] }) {
  const [composing, setComposing] = useState<{ order?: BookshopClientOrderView } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const open = orders.find((o) => o.id === openId) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {suppliers.length ? (
        <div>
          <WriteGate>
            <Button variant="primary" onClick={() => setComposing({})}>
              Nouvelle commande
            </Button>
          </WriteGate>
        </div>
      ) : (
        <Alert tone="info">Aucune librairie ne partage son catalogue avec votre église pour l&apos;instant.</Alert>
      )}
      <DataTable
        data={orders}
        emptyMessage="Aucune commande."
        columns={[
          { header: "Librairie", primary: true, accessor: (o) => o.supplier.name },
          { header: "État", accessor: (o) => <OrderStatusChip status={o.status} /> },
          { header: "Créée le", accessor: (o) => date(o.createdAt), hideOnMobile: true },
          { header: "Sachets", align: "right", accessor: (o) => o.bags.length },
          { header: "Livres", align: "right", accessor: (o) => `${o.books}${o.unavailable ? ` (${o.unavailable} indispo.)` : ""}` },
          { header: "Montant", align: "right", accessor: (o) => euro(o.total) },
        ]}
        actions={(o) => (
          <Button variant="secondary" size="sm" onClick={() => setOpenId(o.id)}>
            Ouvrir
          </Button>
        )}
      />
      {open && (
        <OrderModal
          key={open.id}
          order={open}
          onClose={() => setOpenId(null)}
          onEdit={() => {
            setOpenId(null);
            setComposing({ order: open });
          }}
        />
      )}
      {composing && <Composer suppliers={suppliers} order={composing.order} onClose={() => setComposing(null)} />}
    </div>
  );
}

function OrderModal({ order, onClose, onEdit }: { readonly order: BookshopClientOrderView; readonly onClose: () => void; readonly onEdit: () => void }) {
  const { call, busy } = useBookshopApi();
  const [cancelling, setCancelling] = useState(false);
  const act = (action: "send" | "cancel", success: string) => call(`/api/bookshop/orders/${order.id}`, { method: "PATCH", json: { action } }, success);
  return (
    <Modal open onClose={onClose} title={`Commande à ${order.supplier.name}`} size="lg">
      <div className="flex flex-col gap-4">
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <OrderStatusChip status={order.status} /> {order.books} livre{order.books > 1 ? "s" : ""} · {euro(order.total)}
        </p>
        {order.note && <p className="rounded-control bg-surface-sunken p-2 text-sm text-ink">{order.note}</p>}
        <p className="text-sm text-ink-muted">La librairie ne reçoit que le prénom et l&apos;initiale du nom de chaque sachet ; le nom complet et le téléphone restent dans votre église.</p>
        {order.bags.map((b) => (
          <div key={b.id} className="rounded-control border border-line p-2">
            <p className="font-semibold text-ink">
              {b.fullName}
              {b.phone ? ` · ${b.phone}` : ""} <span className="font-normal text-ink-muted">({b.label})</span>
            </p>
            <ul className="text-sm text-ink">
              {b.lines.map((l) => (
                <li key={l.id}>
                  {l.quantity} × {l.title}
                  {l.unavailable > 0 && <span className="text-danger"> — {l.unavailable} indisponible{l.unavailable > 1 ? "s" : ""}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
        <div className="flex flex-wrap gap-2 border-t border-line pt-3">
          <WriteGate>
          {order.status === "DRAFT" && (
            <>
              <Button variant="secondary" onClick={onEdit}>
                Modifier
              </Button>
              <Button variant="primary" disabled={busy} onClick={async () => (await act("send", "Commande envoyée")) && onClose()}>
                Envoyer à la librairie
              </Button>
            </>
          )}
          {ORDER_CANCELLABLE.includes(order.status) && (
            <Button variant="ghost" onClick={() => setCancelling(true)}>
              Annuler la commande
            </Button>
          )}
          </WriteGate>
        </div>
      </div>
      <ConfirmModal
        open={cancelling}
        title="Annuler la commande ?"
        message="La librairie est prévenue si la commande lui a déjà été envoyée."
        confirmLabel="Annuler la commande"
        cancelLabel="Garder"
        confirming={busy}
        onCancel={() => setCancelling(false)}
        onConfirm={async () => {
          await act("cancel", "Commande annulée");
          setCancelling(false);
          onClose();
        }}
      />
    </Modal>
  );
}

function Composer({ suppliers, order, onClose }: { readonly suppliers: Supplier[]; readonly order?: BookshopClientOrderView; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [supplierId, setSupplierId] = useState(order?.supplier.id ?? suppliers[0]?.id ?? "");
  const [catalog, setCatalog] = useState<BookshopSharedCatalogView | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState(order?.note ?? "");
  const [bags, setBags] = useState<Bag[]>(() =>
    order ? order.bags.map((b) => ({ fullName: b.fullName, phone: b.phone ?? "", lines: b.lines.map((l) => ({ bookId: l.bookId, quantity: l.quantity })) })) : [{ fullName: "", phone: "", lines: [] }]
  );

  useEffect(() => {
    if (!supplierId) return;
    let alive = true;
    fetch(`/api/bookshop/catalogs/${supplierId}`, { cache: "no-store" })
      .then(async (res) => {
        if (!alive) return;
        if (res.ok) {
          setCatalog(await res.json());
          setError(null);
        } else setError("Catalogue indisponible.");
      })
      .catch(() => alive && setError("Connexion impossible."));
    return () => {
      alive = false;
    };
  }, [supplierId]);

  const byId = useMemo(() => new Map((catalog?.books ?? []).map((b) => [b.id, b])), [catalog]);
  const options = (catalog?.books ?? []).map((b) => ({ value: b.id, label: `${bookFullTitle(b)} — ${euro(b.price)} · ${AVAILABILITY_LABEL[b.availability]}` }));
  const total = bags.reduce((a, b) => a + b.lines.reduce((x, l) => x + (byId.get(l.bookId)?.price ?? 0) * l.quantity, 0), 0);
  const valid = bags.length > 0 && bags.every((b) => b.fullName.trim() && b.lines.length && (!b.phone.trim() || isValidPhone(b.phone)));
  const setBag = (i: number, patch: Partial<Bag>) => setBags((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)));

  async function save() {
    const json = { note: note.trim() || null, bags: bags.map((b) => ({ fullName: b.fullName.trim(), phone: b.phone.trim() || null, lines: b.lines })) };
    const ok = order
      ? await call(`/api/bookshop/orders/${order.id}`, { method: "PUT", json }, "Brouillon enregistré")
      : await call("/api/bookshop/orders", { method: "POST", json: { ...json, supplierChurchId: supplierId } }, "Brouillon enregistré ; ouvrez-le pour l'envoyer");
    if (ok) onClose();
  }

  return (
    <Modal open onClose={onClose} title={order ? "Modifier la commande" : "Nouvelle commande"} size="lg">
      <div className="flex flex-col gap-4">
        {!order && suppliers.length > 1 && (
          <Select
            label="Librairie"
            value={supplierId}
            onChange={(e) => {
              setSupplierId(e.target.value);
              setBags([{ fullName: "", phone: "", lines: [] }]);
            }}
            options={suppliers.map((s) => ({ value: s.id, label: s.name }))}
          />
        )}
        {error && <Alert tone="danger">{error}</Alert>}
        <p className="text-sm text-ink-muted">Un sachet par fidèle. La librairie ne reçoit que le prénom et l&apos;initiale du nom ; le nom complet et le téléphone restent dans votre église.</p>
        {bags.map((bag, i) => (
          <fieldset key={i} className="flex flex-col gap-2 rounded-control border border-line p-3">
            <legend className="px-1 font-semibold text-ink">Sachet {i + 1}</legend>
            <div className="grid gap-2 md:grid-cols-2">
              <Input label="Nom complet" value={bag.fullName} onChange={(e) => setBag(i, { fullName: e.target.value })} autoComplete="off" />
              <PhoneInput label="Téléphone (facultatif)" value={bag.phone} onChange={(e) => setBag(i, { phone: e.target.value })} autoComplete="off" />
            </div>
            {bag.lines.length > 0 && (
              <ul className="flex flex-col gap-1">
                {bag.lines.map((l) => {
                  const b = byId.get(l.bookId);
                  const setQty = (q: number) => setBag(i, { lines: q <= 0 ? bag.lines.filter((x) => x.bookId !== l.bookId) : bag.lines.map((x) => (x.bookId === l.bookId ? { ...x, quantity: q } : x)) });
                  return (
                    <li key={l.bookId} className="flex items-center gap-2 text-sm">
                      {b ? <BookTitle title={b.title} series={b.series} volume={b.volume} className="flex-1 font-normal" /> : <span className="min-w-0 flex-1 truncate text-ink">Livre retiré du catalogue</span>}
                      <IconButton icon={Minus} size="sm" aria-label={`Un de moins : ${b ? bookFullTitle(b) : ""}`} onClick={() => setQty(l.quantity - 1)} />
                      <span className="w-6 text-center tabular-nums">{l.quantity}</span>
                      <IconButton icon={Plus} size="sm" aria-label={`Un de plus : ${b ? bookFullTitle(b) : ""}`} onClick={() => setQty(l.quantity + 1)} />
                    </li>
                  );
                })}
              </ul>
            )}
            <div className="flex flex-wrap items-end gap-2">
              <Select
                label="Ajouter un livre"
                placeholder={catalog ? "Choisir un livre" : "Chargement du catalogue…"}
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return;
                  setBag(i, { lines: bag.lines.some((l) => l.bookId === id) ? bag.lines.map((l) => (l.bookId === id ? { ...l, quantity: l.quantity + 1 } : l)) : [...bag.lines, { bookId: id, quantity: 1 }] });
                }}
                options={options}
              />
              {bags.length > 1 && <IconButton icon={Trash2} aria-label={`Retirer le sachet ${i + 1}`} onClick={() => setBags((bs) => bs.filter((_, j) => j !== i))} />}
            </div>
          </fieldset>
        ))}
        <div>
          <Button variant="secondary" onClick={() => setBags((bs) => [...bs, { fullName: "", phone: "", lines: [] }])}>
            Ajouter un sachet
          </Button>
        </div>
        <Textarea label="Note pour la librairie (facultatif)" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        {!catalog && !error && <EmptyState size="sm" title="Chargement du catalogue…" />}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3">
          <span className="font-semibold text-ink">Total indicatif : {euro(total)}</span>
          <Button variant="primary" disabled={busy || !valid || !catalog} onClick={save}>
            {busy ? "Enregistrement…" : "Enregistrer le brouillon"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
