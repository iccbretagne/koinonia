"use client";

import { useState } from "react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import type { BookshopSupplierOrderView } from "@/modules/bookshop";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/modules/bookshop/schemas";
import { useBookshopWritable, WriteGate } from "../_components/BookshopMode";
import { euro, useBookshopApi } from "../_components/useBookshopApi";
import { OrderStatusChip } from "./OrdersClient";

const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("fr-FR") : "—");

/** Commandes reçues d'autres églises (fournisseur) : libellés « Prénom I. » seulement. */
export default function IncomingOrders({ orders }: { readonly orders: BookshopSupplierOrderView[] }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const open = orders.find((o) => o.id === openId) ?? null;
  return (
    <>
      <DataTable
        data={orders}
        emptyMessage="Aucune commande reçue."
        columns={[
          { header: "Église", primary: true, accessor: (o) => o.client.name },
          { header: "État", accessor: (o) => <OrderStatusChip status={o.status} /> },
          { header: "Envoyée le", accessor: (o) => date(o.sentAt), hideOnMobile: true },
          { header: "Livres", align: "right", accessor: (o) => `${o.books}${o.unavailable ? ` (${o.unavailable} indispo.)` : ""}` },
          { header: "Montant", align: "right", accessor: (o) => euro(o.total) },
        ]}
        actions={(o) => (
          <Button variant="secondary" size="sm" onClick={() => setOpenId(o.id)}>
            Ouvrir
          </Button>
        )}
      />
      {open && <SupplyModal key={open.id} order={open} onClose={() => setOpenId(null)} />}
    </>
  );
}

function SupplyModal({ order, onClose }: { readonly order: BookshopSupplierOrderView; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [method, setMethod] = useState("TRANSFER");
  const writable = useBookshopWritable();
  const editable = ["SENT", "RECEIVED", "PREPARING"].includes(order.status);
  const [unavailable, setUnavailable] = useState<Record<string, string>>(() => Object.fromEntries(order.bags.flatMap((b) => b.lines.map((l) => [l.id, String(l.unavailable)]))));
  const act = (json: unknown, success: string) => call(`/api/bookshop/orders/${order.id}/supply`, { method: "PATCH", json }, success);
  const changed = order.bags.flatMap((b) => b.lines).filter((l) => String(l.unavailable) !== unavailable[l.id]);

  return (
    <Modal open onClose={onClose} title={`Commande de ${order.client.name}`} size="lg">
      <div className="flex flex-col gap-4">
        <p className="flex flex-wrap items-center gap-2 text-sm text-ink-muted">
          <OrderStatusChip status={order.status} /> Envoyée le {date(order.sentAt)} · {order.books} livre{order.books > 1 ? "s" : ""} · {euro(order.total)}
        </p>
        {order.note && <p className="rounded-control bg-surface-sunken p-2 text-sm text-ink">{order.note}</p>}

        <section aria-label="Quantités par titre">
          <h3 className="font-semibold text-ink">À préparer</h3>
          <ul className="text-sm text-ink">
            {order.titles.map((t) => (
              <li key={t.bookId} className="flex justify-between gap-2 border-b border-line py-1">
                <span>{t.title}</span>
                <span className="tabular-nums">
                  {t.quantity - t.unavailable}
                  {t.unavailable ? ` / ${t.quantity}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </section>

        <section className="flex flex-col gap-2" aria-label="Sachets">
          <h3 className="font-semibold text-ink">Sachets</h3>
          {order.bags.map((b) => (
            <div key={b.id} className="rounded-control border border-line p-2">
              <p className="font-semibold text-ink">{b.label}</p>
              <ul className="flex flex-col gap-1 text-sm">
                {b.lines.map((l) => (
                  <li key={l.id} className="flex items-center justify-between gap-2">
                    <span>
                      {l.quantity} × {l.title}
                    </span>
                    {editable ? (
                      <Input
                        label={`Indisponibles : ${l.title}`}
                        hideLabel
                        type="number"
                        inputMode="numeric"
                        min={0}
                        max={l.quantity}
                        className="w-20"
                        value={unavailable[l.id] ?? "0"}
                        onChange={(e) => setUnavailable((u) => ({ ...u, [l.id]: e.target.value }))}
                      />
                    ) : (
                      l.unavailable > 0 && <span className="text-danger">{l.unavailable} indisponible{l.unavailable > 1 ? "s" : ""}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
          {editable && writable && (
            <Button
              variant="secondary"
              disabled={busy || !changed.length}
              onClick={() => act({ action: "unavailable", lines: changed.map((l) => ({ lineId: l.id, unavailable: Math.max(0, Math.min(l.quantity, Number(unavailable[l.id]) || 0)) })) }, "Indisponibilités enregistrées")}
            >
              Enregistrer les indisponibilités
            </Button>
          )}
        </section>

        <div className="flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <WriteGate>
          {order.status === "SENT" && (
            <Button variant="secondary" disabled={busy} onClick={() => act({ action: "receive" }, "Commande reçue")}>
              Marquer reçue
            </Button>
          )}
          {(order.status === "SENT" || order.status === "RECEIVED") && (
            <Button variant="secondary" disabled={busy} onClick={() => act({ action: "prepare" }, "Commande en préparation")}>
              Commencer la préparation
            </Button>
          )}
          {editable && (
            <Button variant="primary" disabled={busy || changed.length > 0} onClick={() => act({ action: "ready" }, "Commande prête ; l'église est prévenue")}>
              Marquer prête
            </Button>
          )}
          {order.status === "READY" && (
            <Button variant="primary" disabled={busy} onClick={() => act({ action: "deliver" }, "Commande remise : vente enregistrée")}>
              Remettre à l&apos;église
            </Button>
          )}
          {order.status === "DELIVERED" && (
            <>
              <Select label="Réglée par" value={method} onChange={(e) => setMethod(e.target.value)} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
              <Button variant="primary" disabled={busy} onClick={() => act({ action: "settle", method }, "Commande réglée")}>
                Marquer réglée
              </Button>
            </>
          )}
          </WriteGate>
        </div>
      </div>
    </Modal>
  );
}
