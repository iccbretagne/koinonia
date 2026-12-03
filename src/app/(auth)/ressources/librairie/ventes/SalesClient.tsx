"use client";

import { useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Receipt } from "lucide-react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import Textarea from "@/components/ui/Textarea";
import type { BookshopSaleView, BookshopSessionView } from "@/modules/bookshop";
import { PAYMENT_METHODS, PAYMENT_METHOD_LABEL } from "@/modules/bookshop/schemas";
import { euro, useBookshopApi } from "../_components/useBookshopApi";
import { OUTSIDE_SESSION } from "./_outside";

const STATUS = { OPEN: { tone: "info", label: "Ouverte" }, CLOSED: { tone: "warning", label: "À valider" }, VALIDATED: { tone: "success", label: "Validée" } } as const;
const when = (iso: string) => new Date(iso).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
const methods = (s: BookshopSaleView) => s.payments.map((p) => `${PAYMENT_METHOD_LABEL[p.method]} ${euro(p.amount)}`).join(" + ");

export default function SalesClient({
  sessions,
  selectedId,
  outsideCount,
  sales,
  openSessionId,
  canSell,
  canManage,
}: {
  readonly sessions: BookshopSessionView[];
  readonly selectedId: string | null;
  readonly outsideCount: number;
  readonly sales: BookshopSaleView[];
  readonly openSessionId: string | null;
  readonly canSell: boolean;
  readonly canManage: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { call, busy } = useBookshopApi();
  const [refunding, setRefunding] = useState<BookshopSaleView | null>(null);
  const selected = sessions.find((s) => s.id === selectedId) ?? null;
  const outside = selectedId === OUTSIDE_SESSION;
  if (!sessions.length && !outsideCount) return <EmptyState icon={Receipt} title="Aucune session de caisse" description="Les sessions apparaissent ici dès l'ouverture de la caisse." />;
  // L'équipe fait un avoir dans la session ouverte ; un responsable aussi sur une session passée.
  const canRefund = (s: BookshopSaleView) => !s.refundOfId && !!openSessionId && (canManage || (canSell && s.sessionId === openSessionId)) && s.lines.some((l) => l.quantity - l.refunded > 0);
  return (
    <div className="flex flex-col gap-6">
      <Select
        label="Session"
        value={selectedId ?? ""}
        onChange={(e) => router.push(`${pathname}?session=${encodeURIComponent(e.target.value)}`)}
        options={[
          ...sessions.map((s) => ({ value: s.id, label: `${when(s.openedAt)}${s.event ? ` — ${s.event.title}` : ""} — ${STATUS[s.status].label} — ${euro(s.revenue)}` })),
          ...(outsideCount ? [{ value: OUTSIDE_SESSION, label: `Hors session — ${outsideCount} vente${outsideCount > 1 ? "s" : ""}` }] : []),
        ]}
        className="md:w-[32rem]"
      />
      {outside && <p className="text-sm text-ink-muted">Ventes enregistrées sans session de caisse : historique repris d&apos;eLib et commandes remises à d&apos;autres églises.</p>}
      {selected && (
        <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4" aria-label="Session">
          <div className="flex flex-wrap items-center gap-2">
            <StatusChip tone={STATUS[selected.status].tone}>{STATUS[selected.status].label}</StatusChip>
            <span className="text-sm text-ink-muted">
              Ouverte {when(selected.openedAt)}
              {selected.openedBy ? ` par ${selected.openedBy}` : ""}
              {selected.closedAt ? ` · clôturée ${when(selected.closedAt)}${selected.closedBy ? ` par ${selected.closedBy}` : ""}` : ""}
              {selected.validatedAt ? ` · validée${selected.validatedBy ? ` par ${selected.validatedBy}` : ""}` : ""}
            </span>
            {canManage && selected.status === "CLOSED" && (
              <Button variant="primary" size="sm" className="ml-auto" disabled={busy} onClick={() => call(`/api/bookshop/sessions/${selected.id}/validate`, { method: "POST" }, "Journée validée")}>
                Valider la journée
              </Button>
            )}
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm md:grid-cols-4">
            <dt className="text-ink-muted">Ventes</dt>
            <dd className="tabular-nums text-ink">{selected.sales}</dd>
            <dt className="text-ink-muted">Recette</dt>
            <dd className="tabular-nums text-ink">{euro(selected.revenue)}</dd>
            <dt className="text-ink-muted">Fond de caisse</dt>
            <dd className="tabular-nums text-ink">{euro(selected.openingCash)}</dd>
            {PAYMENT_METHODS.filter((m) => selected.byMethod[m]).map((m) => (
              <div key={m} className="contents">
                <dt className="text-ink-muted">{PAYMENT_METHOD_LABEL[m]}</dt>
                <dd className="tabular-nums text-ink">{euro(selected.byMethod[m])}</dd>
              </div>
            ))}
            {selected.countedCash !== null && (
              <>
                <dt className="text-ink-muted">Espèces attendues / comptées</dt>
                <dd className="tabular-nums text-ink">
                  {euro(selected.expectedCash ?? 0)} / {euro(selected.countedCash)}
                </dd>
                <dt className="text-ink-muted">Écart</dt>
                <dd className={`tabular-nums ${selected.discrepancy ? "text-warning" : "text-ink"}`}>
                  {euro(selected.discrepancy ?? 0)}
                  {selected.discrepancyReason ? ` — ${selected.discrepancyReason}` : ""}
                </dd>
              </>
            )}
          </dl>
        </section>
      )}
      <DataTable
        data={sales}
        columns={[
          { header: outside ? "Date" : "Heure", accessor: (s) => (outside ? when(s.createdAt) : new Date(s.createdAt).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })) },
          {
            header: "Livres",
            primary: true,
            accessor: (s) => (
              <span className="flex flex-col">
                {s.refundOfId && (
                  <span>
                    <StatusChip tone="warning">Avoir</StatusChip>
                  </span>
                )}
                {s.lines.map((l) => (
                  <span key={l.id} className="text-ink">
                    {Math.abs(l.quantity)} × {l.title}
                    {l.discountPct ? ` (−${l.discountPct} %)` : ""}
                    {l.refunded ? <span className="text-ink-muted"> · {l.refunded} rendu{l.refunded > 1 ? "s" : ""}</span> : null}
                  </span>
                ))}
              </span>
            ),
          },
          { header: "Total", align: "right", accessor: (s) => euro(s.total) },
          { header: "Règlement", accessor: methods, hideOnMobile: true },
          { header: "Vendeur", accessor: (s) => s.seller ?? "—", hideOnMobile: true },
        ]}
        actions={(s) =>
          canRefund(s) ? (
            <Button size="sm" variant="ghost" onClick={() => setRefunding(s)}>
              Faire un avoir
            </Button>
          ) : null
        }
        emptyState={<EmptyState size="sm" title={outside ? "Aucune vente hors session" : "Aucune vente dans cette session"} />}
      />
      {refunding && <RefundModal sale={refunding} onClose={() => setRefunding(null)} />}
    </div>
  );
}

function RefundModal({ sale, onClose }: { readonly sale: BookshopSaleView; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [key] = useState(() => crypto.randomUUID());
  const [qty, setQty] = useState<Record<string, string>>({});
  const [method, setMethod] = useState<(typeof PAYMENT_METHODS)[number]>(sale.payments[0]?.method ?? "CASH");
  const [note, setNote] = useState("");
  const lines = sale.lines
    .map((l) => ({ ...l, left: l.quantity - l.refunded, n: Math.min(Number(qty[l.id] || 0), l.quantity - l.refunded) }))
    .filter((l) => l.left > 0);
  const chosen = lines.filter((l) => l.n > 0);
  const estimate = chosen.reduce((a, l) => a + (l.total * l.n) / l.quantity, 0);
  return (
    <Modal open onClose={onClose} title="Avoir sur une vente">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">Les livres rendus retournent au stock, aux mêmes origines que la vente. L&apos;avoir est enregistré dans la session ouverte.</p>
        {lines.map((l) => (
          <div key={l.id} className="flex items-end gap-3">
            <span className="flex-1 text-ink">
              {l.title} <span className="text-sm text-ink-muted">({l.left} à rendre au plus)</span>
            </span>
            <Input label={`Quantité rendue de ${l.title}`} hideLabel inputMode="numeric" className="w-20" value={qty[l.id] ?? ""} placeholder="0" onChange={(e) => setQty((q) => ({ ...q, [l.id]: e.target.value.replace(/\D/g, "") }))} />
          </div>
        ))}
        <Select label="Remboursement" value={method} onChange={(e) => setMethod(e.target.value as (typeof PAYMENT_METHODS)[number])} options={PAYMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
        <Textarea label="Motif" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        {chosen.length > 0 && <p className="font-semibold text-ink">À rembourser : environ {euro(estimate)}</p>}
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy || !chosen.length}
            onClick={async () => {
              const ok = await call(`/api/bookshop/sales/${sale.id}/refund`, { method: "POST", json: { idempotencyKey: key, lines: chosen.map((l) => ({ lineId: l.id, quantity: l.n })), method, note: note || null } }, "Avoir enregistré");
              if (ok) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer l'avoir"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
