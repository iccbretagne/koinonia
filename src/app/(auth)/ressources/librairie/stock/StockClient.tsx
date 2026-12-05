"use client";

import { useMemo, useState } from "react";
import { Package, Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import SearchInput from "@/components/ui/SearchInput";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import Textarea from "@/components/ui/Textarea";
import BookTitle from "@/components/bookshop/BookTitle";
import { ADJUSTMENT_REASONS, ADJUSTMENT_REASON_LABEL, bookFullTitle, bookMatches } from "@/modules/bookshop/schemas";
import type { BookshopOriginView } from "@/modules/bookshop";
import { MetanoiaLink } from "../_components/Metanoia";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

type Tab = "stock" | "receipts" | "adjustments" | "inventory";

interface StockRow {
  bookId: string;
  code: string | null;
  title: string;
  series: string | null;
  volume: string | null;
  author: string | null;
  isPack: boolean;
  active: boolean;
  minStock: number;
  total: number;
  low: boolean;
  byOrigin: { originId: string; name: string; quantity: number }[];
}
interface Ref {
  id: string;
  title?: string;
  name?: string;
  code?: string | null;
}
interface ReceiptRow {
  id: string;
  date: string;
  quantity: number;
  unitCost: number | null;
  reversePct: number;
  note: string | null;
  book: Ref;
  origin: Ref;
  createdBy: string | null;
}
interface AdjustmentRow {
  id: string;
  delta: number;
  reason: keyof typeof ADJUSTMENT_REASON_LABEL;
  note: string | null;
  status: "PENDING" | "APPLIED" | "REJECTED";
  createdAt: string;
  reviewNote: string | null;
  book: Ref;
  origin: Ref;
  declaredBy: string | null;
  reviewedBy: string | null;
}
interface BookRef {
  id: string;
  title: string;
  code: string | null;
  active: boolean;
}

const STATUS = { PENDING: { tone: "warning", label: "À relire" }, APPLIED: { tone: "success", label: "Appliqué" }, REJECTED: { tone: "neutral", label: "Refusé" } } as const;
const fmtDate = (iso: string) => new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso).toLocaleDateString("fr-FR");
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

export default function StockClient({
  stock,
  origins,
  receipts,
  batches,
  adjustments,
  books,
  canWrite,
  canManage,
  initialTab = "stock",
}: {
  readonly stock: StockRow[];
  readonly origins: BookshopOriginView[];
  readonly receipts: ReceiptRow[];
  readonly batches: BatchRow[];
  readonly adjustments: AdjustmentRow[];
  readonly books: BookRef[];
  readonly canWrite: boolean;
  readonly canManage: boolean;
  readonly initialTab?: "stock" | "adjustments";
}) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const pending = adjustments.filter((a) => a.status === "PENDING").length;
  const tabs = [
    { value: "stock" as const, label: "Stock" },
    { value: "receipts" as const, label: "Réceptions" },
    { value: "adjustments" as const, label: "Ajustements", count: pending || undefined },
    ...(canWrite ? [{ value: "inventory" as const, label: "Inventaire" }] : []),
  ];
  return (
    <div className="flex flex-col gap-4">
      <Tabs tabs={tabs} value={tab} onChange={setTab} ariaLabel="Vues du stock" idBase="bookshop-stock" />
      <TabPanel idBase="bookshop-stock" value={tab}>
        {tab === "stock" && <StockTab stock={stock} />}
        {tab === "receipts" && <ReceiptsTab batches={batches} receipts={receipts} origins={origins} books={books} canWrite={canWrite} />}
        {tab === "adjustments" && <AdjustmentsTab adjustments={adjustments} origins={origins} books={books} canWrite={canWrite} canManage={canManage} />}
        {tab === "inventory" && canWrite && <InventoryTab stock={stock} origins={origins} canManage={canManage} />}
      </TabPanel>
    </div>
  );
}

function StockTab({ stock }: { readonly stock: StockRow[] }) {
  const [q, setQ] = useState("");
  const [lowOnly, setLowOnly] = useState(false);
  const rows = useMemo(() => {
    return stock
      .filter((s) => s.active || s.total !== 0)
      .filter((s) => (!lowOnly || s.low) && bookMatches(s, q))
      .map((s) => ({ ...s, id: s.bookId }));
  }, [stock, q, lowOnly]);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchInput aria-label="Rechercher dans le stock" placeholder="Titre, auteur, ISBN…" value={q} onChange={(e) => setQ(e.target.value)} className="md:flex-1" />
        <Button variant={lowOnly ? "primary" : "secondary"} aria-pressed={lowOnly} onClick={() => setLowOnly((v) => !v)}>
          Stock faible ({stock.filter((s) => s.low).length})
        </Button>
      </div>
      <DataTable
        data={rows}
        columns={[
          { header: "Livre", primary: true, accessor: (s) => <BookTitle title={s.title} series={s.series} volume={s.volume} /> },
          { header: "Par origine", accessor: (s) => (s.isPack ? "Pack (selon ses livres)" : s.byOrigin.map((o) => `${o.name} : ${o.quantity}`).join(" · ") || "—"), hideOnMobile: true },
          { header: "En stock", align: "right", accessor: (s) => s.total },
          { header: "", accessor: (s) => (s.low ? <StatusChip tone="warning">Stock faible</StatusChip> : null) },
        ]}
        emptyState={<EmptyState icon={Package} size="sm" title={stock.length ? "Aucun livre pour ce filtre" : "Aucun livre au catalogue"} />}
      />
    </div>
  );
}

interface BatchRow {
  id: string;
  date: string;
  label: string;
  externalRef: string | null;
  externalUrl: string | null;
  note: string | null;
  origin: Ref;
  createdBy: string | null;
  quantity: number;
  lines: { id: string; book: Ref; quantity: number; unitCost: number | null; reversePct: number }[];
}
interface LineForm {
  key: number;
  bookId: string;
  quantity: string;
  unitCost: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function ReceiptsTab({
  batches,
  receipts,
  origins,
  books,
  canWrite,
}: {
  readonly batches: BatchRow[];
  readonly receipts: ReceiptRow[];
  readonly origins: BookshopOriginView[];
  readonly books: BookRef[];
  readonly canWrite: boolean;
}) {
  const usable = origins.filter((o) => !o.archived);
  const [creating, setCreating] = useState(false);
  const [shown, setShown] = useState<BatchRow | null>(null);
  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div>
          <Button variant="primary" onClick={() => setCreating(true)} disabled={!usable.length || !books.length}>
            Nouveau lot
          </Button>
          {!usable.length && <p className="mt-2 text-sm text-ink-muted">Déclarez d&apos;abord une origine de stock dans les paramètres.</p>}
        </div>
      )}
      <DataTable
        data={batches}
        columns={[
          { header: "Lot", primary: true, accessor: (b) => b.label },
          { header: "Date", accessor: (b) => fmtDate(b.date) },
          { header: "Origine", accessor: (b) => b.origin.name },
          { header: "Livres", align: "right", accessor: (b) => b.lines.length, hideOnMobile: true },
          { header: "Exemplaires", align: "right", accessor: (b) => b.quantity },
          { header: "Metanoia", accessor: (b) => <MetanoiaLink value={b} /> },
        ]}
        actions={(b) => (
          <Button size="sm" variant="ghost" onClick={() => setShown(b)}>
            Détail
          </Button>
        )}
        emptyState={<EmptyState size="sm" title="Aucun lot de réception" />}
      />
      {receipts.length > 0 && (
        <>
          <h3 className="mt-4 text-base font-semibold text-ink">Réceptions sans lot</h3>
          <p className="text-sm text-ink-muted">Réceptions faites au scanner ou à l&apos;unité.</p>
          <DataTable
            data={receipts}
            columns={[
              { header: "Livre", primary: true, accessor: (r) => r.book.title },
              { header: "Date", accessor: (r) => fmtDate(r.date) },
              { header: "Origine", accessor: (r) => `${r.origin.name} (${r.reversePct} %)` },
              { header: "Quantité", align: "right", accessor: (r) => r.quantity },
              { header: "Coût unitaire", align: "right", accessor: (r) => (r.unitCost === null ? "—" : euro(r.unitCost)), hideOnMobile: true },
              { header: "Par", accessor: (r) => r.createdBy ?? "—", hideOnMobile: true },
            ]}
          />
        </>
      )}
      {creating && <NewBatchModal origins={usable} books={books.filter((b) => b.active)} onClose={() => setCreating(false)} />}
      {shown && <BatchModal batch={shown} canWrite={canWrite} onClose={() => setShown(null)} />}
    </div>
  );
}

function NewBatchModal({ origins, books, onClose }: { readonly origins: BookshopOriginView[]; readonly books: BookRef[]; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [head, setHead] = useState({ label: "", originId: origins[0]?.id ?? "", date: today(), externalRef: "", externalUrl: "", note: "" });
  const [lines, setLines] = useState<LineForm[]>([{ key: 0, bookId: "", quantity: "", unitCost: "" }]);
  const setLine = (key: number, patch: Partial<LineForm>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const chosen = new Set(lines.map((l) => l.bookId).filter(Boolean));
  const valid = head.label.trim() && head.originId && lines.length > 0 && lines.every((l) => l.bookId && Number(l.quantity) > 0);
  const origin = origins.find((o) => o.id === head.originId);
  async function submit() {
    const ok = await call(
      "/api/bookshop/receipt-batches",
      {
        method: "POST",
        json: {
          ...head,
          externalRef: head.externalRef || null,
          externalUrl: head.externalUrl || null,
          note: head.note || null,
          lines: lines.map((l) => ({ bookId: l.bookId, quantity: Number(l.quantity), unitCost: l.unitCost ? Number(l.unitCost.replace(",", ".")) : null })),
        },
      },
      "Lot enregistré"
    );
    if (ok) onClose();
  }
  return (
    <Modal open onClose={onClose} title="Nouveau lot de réception" size="lg">
      <div className="flex flex-col gap-4">
        <Input label="Nom du lot" value={head.label} onChange={(e) => setHead({ ...head, label: e.target.value })} placeholder={origin ? `${origin.name} — ${fmtDate(head.date)}` : undefined} />
        <div className="grid gap-4 md:grid-cols-2">
          <Select label="Origine" value={head.originId} onChange={(e) => setHead({ ...head, originId: e.target.value })} options={origins.map((o) => ({ value: o.id, label: `${o.name} — ${o.reversePct} % dû` }))} />
          <Input label="Date" type="date" value={head.date} onChange={(e) => setHead({ ...head, date: e.target.value })} />
        </div>
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm font-medium text-ink">Livres reçus</legend>
          {lines.map((l, i) => (
            <div key={l.key} className="grid grid-cols-[1fr_auto] items-end gap-2 rounded-lg border border-line p-3 md:grid-cols-[1fr_7rem_8rem_auto] md:border-0 md:p-0">
              <div className="col-span-2 md:col-span-1">
                <Select
                  label={`Livre ${i + 1}`}
                  value={l.bookId}
                  onChange={(e) => setLine(l.key, { bookId: e.target.value })}
                  options={books.filter((b) => b.id === l.bookId || !chosen.has(b.id)).map((b) => ({ value: b.id, label: b.code ? `${b.title} (${b.code})` : b.title }))}
                  placeholder="Choisir…"
                />
              </div>
              <Input label="Quantité" inputMode="numeric" value={l.quantity} onChange={(e) => setLine(l.key, { quantity: e.target.value })} />
              <Input label="Coût (€)" inputMode="decimal" value={l.unitCost} onChange={(e) => setLine(l.key, { unitCost: e.target.value })} hint="Facultatif" />
              <IconButton aria-label={`Retirer le livre ${i + 1}`} icon={Trash2} onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))} disabled={lines.length === 1} />
            </div>
          ))}
          <div>
            <Button variant="secondary" size="sm" onClick={() => setLines((ls) => [...ls, { key: Math.max(...ls.map((x) => x.key)) + 1, bookId: "", quantity: "", unitCost: "" }])} disabled={lines.length >= 200}>
              Ajouter un livre
            </Button>
          </div>
        </fieldset>
        <div className="grid gap-4 md:grid-cols-2">
          <Input label="Référence Metanoia" value={head.externalRef} onChange={(e) => setHead({ ...head, externalRef: e.target.value })} hint="Facultatif" />
          <Input label="Lien Metanoia (https)" type="url" value={head.externalUrl} onChange={(e) => setHead({ ...head, externalUrl: e.target.value })} hint="Facultatif" />
        </div>
        <Textarea label="Note" value={head.note} onChange={(e) => setHead({ ...head, note: e.target.value })} rows={2} />
        <p className="text-sm text-ink-muted">
          {plural(lines.reduce((a, l) => a + (Number(l.quantity) || 0), 0), "exemplaire", "exemplaires")}. Les livres et quantités ne se modifient plus : une erreur se corrige par un ajustement. Le nom, la note et le lien Metanoia se complètent ensuite.
        </p>
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button variant="primary" onClick={submit} disabled={busy || !valid}>
            {busy ? "Enregistrement…" : "Enregistrer le lot"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function BatchModal({ batch, canWrite, onClose }: { readonly batch: BatchRow; readonly canWrite: boolean; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [form, setForm] = useState({ label: batch.label, externalRef: batch.externalRef ?? "", externalUrl: batch.externalUrl ?? "", note: batch.note ?? "" });
  async function save() {
    const ok = await call(
      `/api/bookshop/receipt-batches/${batch.id}`,
      { method: "PATCH", json: { label: form.label, externalRef: form.externalRef || null, externalUrl: form.externalUrl || null, note: form.note || null } },
      "Lot mis à jour"
    );
    if (ok) onClose();
  }
  return (
    <Modal open onClose={onClose} title={batch.label} size="lg">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">
          {fmtDate(batch.date)} · {batch.origin.name} · {plural(batch.quantity, "exemplaire", "exemplaires")}
          {batch.createdBy ? ` · saisi par ${batch.createdBy}` : ""}
        </p>
        <DataTable
          data={batch.lines}
          columns={[
            { header: "Livre", primary: true, accessor: (l) => l.book.title },
            { header: "Quantité", align: "right", accessor: (l) => l.quantity },
            { header: "Coût unitaire", align: "right", accessor: (l) => (l.unitCost === null ? "—" : euro(l.unitCost)) },
            { header: "Dû à l'origine", align: "right", accessor: (l) => `${l.reversePct} %`, hideOnMobile: true },
          ]}
        />
        {canWrite ? (
          <>
            <Input label="Nom du lot" value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} />
            <div className="grid gap-4 md:grid-cols-2">
              <Input label="Référence Metanoia" value={form.externalRef} onChange={(e) => setForm({ ...form, externalRef: e.target.value })} />
              <Input label="Lien Metanoia (https)" type="url" value={form.externalUrl} onChange={(e) => setForm({ ...form, externalUrl: e.target.value })} />
            </div>
            <Textarea label="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={2} />
            <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
              <Button variant="secondary" onClick={onClose}>
                Fermer
              </Button>
              <Button variant="primary" onClick={save} disabled={busy || !form.label.trim()}>
                {busy ? "Enregistrement…" : "Enregistrer"}
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="text-sm">
              Metanoia : <MetanoiaLink value={batch} />
            </p>
            {batch.note && <p className="text-sm text-ink-muted">{batch.note}</p>}
          </>
        )}
      </div>
    </Modal>
  );
}

function AdjustmentsTab({
  adjustments,
  origins,
  books,
  canWrite,
  canManage,
}: {
  readonly adjustments: AdjustmentRow[];
  readonly origins: BookshopOriginView[];
  readonly books: BookRef[];
  readonly canWrite: boolean;
  readonly canManage: boolean;
}) {
  const { call, busy } = useBookshopApi();
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ bookId: "", originId: origins[0]?.id ?? "", sign: "-1", quantity: "", reason: "DAMAGE", note: "" });
  async function submit() {
    const ok = await call(
      "/api/bookshop/adjustments",
      { method: "POST", json: { bookId: form.bookId, originId: form.originId, delta: Number(form.sign) * Number(form.quantity), reason: form.reason, note: form.note || null } },
      canManage ? "Ajustement appliqué" : "Ajustement envoyé en relecture"
    );
    if (ok) {
      setForm((f) => ({ ...f, bookId: "", quantity: "", note: "" }));
      setOpen(false);
    }
  }
  const review = (id: string, decision: "apply" | "reject") => call(`/api/bookshop/adjustments/${id}`, { method: "PATCH", json: { decision } }, decision === "apply" ? "Ajustement appliqué" : "Ajustement refusé");
  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div>
          <Button variant="primary" onClick={() => setOpen(true)} disabled={!origins.length || !books.length}>
            Déclarer un ajustement
          </Button>
          {!canManage && <p className="mt-2 text-sm text-ink-muted">Vos ajustements comptent une fois relus par un responsable.</p>}
        </div>
      )}
      <DataTable
        data={adjustments}
        columns={[
          { header: "Livre", primary: true, accessor: (a) => a.book.title },
          { header: "Quantité", align: "right", accessor: (a) => (a.delta > 0 ? `+${a.delta}` : a.delta) },
          { header: "Motif", accessor: (a) => ADJUSTMENT_REASON_LABEL[a.reason] + (a.note ? ` — ${a.note}` : "") },
          { header: "Origine", accessor: (a) => a.origin.name, hideOnMobile: true },
          { header: "Déclaré", accessor: (a) => `${fmtDate(a.createdAt)}${a.declaredBy ? ` par ${a.declaredBy}` : ""}`, hideOnMobile: true },
          { header: "État", accessor: (a) => <StatusChip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</StatusChip> },
        ]}
        actions={(a) =>
          canManage && a.status === "PENDING" ? (
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" disabled={busy} onClick={() => review(a.id, "apply")}>
                Appliquer
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => review(a.id, "reject")}>
                Refuser
              </Button>
            </span>
          ) : null
        }
        emptyState={<EmptyState size="sm" title="Aucun ajustement" />}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Déclarer un ajustement">
        <div className="flex flex-col gap-4">
          <Select label="Livre" value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })} options={books.map((b) => ({ value: b.id, label: b.code ? `${b.title} (${b.code})` : b.title }))} placeholder="Choisir…" />
          <Select label="Origine" value={form.originId} onChange={(e) => setForm({ ...form, originId: e.target.value })} options={origins.map((o) => ({ value: o.id, label: o.name }))} />
          <div className="grid gap-4 md:grid-cols-2">
            <Select
              label="Sens"
              value={form.sign}
              onChange={(e) => setForm({ ...form, sign: e.target.value })}
              options={[
                { value: "-1", label: "Retirer du stock" },
                { value: "1", label: "Ajouter au stock" },
              ]}
            />
            <Input label="Nombre d'exemplaires" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
          </div>
          <Select label="Motif" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} options={ADJUSTMENT_REASONS.map((r) => ({ value: r, label: ADJUSTMENT_REASON_LABEL[r] }))} />
          <Textarea label="Précision" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={2} />
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button variant="primary" onClick={submit} disabled={busy || !form.bookId || !form.originId || !(Number(form.quantity) > 0)}>
              {busy ? "Envoi…" : canManage ? "Appliquer" : "Envoyer en relecture"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function InventoryTab({ stock, origins, canManage }: { readonly stock: StockRow[]; readonly origins: BookshopOriginView[]; readonly canManage: boolean }) {
  const { call, busy } = useBookshopApi();
  const [originId, setOriginId] = useState(origins.find((o) => !o.archived)?.id ?? "");
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [q, setQ] = useState("");
  const rows = stock
    .filter((s) => !s.isPack && (s.active || s.byOrigin.some((o) => o.originId === originId)))
    .filter((s) => bookMatches(s, q))
    .map((s) => {
      const expected = s.byOrigin.find((o) => o.originId === originId)?.quantity ?? 0;
      const raw = counts[s.bookId];
      const counted = raw === undefined || raw === "" ? null : Number(raw);
      return { id: s.bookId, title: s.title, series: s.series, volume: s.volume, expected, counted, gap: counted === null || Number.isNaN(counted) ? null : counted - expected };
    });
  const filled = rows.filter((r) => r.counted !== null && !Number.isNaN(r.counted) && r.counted >= 0);
  const gaps = filled.filter((r) => r.gap !== 0).length;
  async function submit() {
    const ok = await call<{ adjustments: number }>(
      "/api/bookshop/inventory",
      { method: "POST", json: { counts: filled.map((r) => ({ bookId: r.id, originId, counted: r.counted })), note: null } },
      canManage ? "Inventaire appliqué" : "Inventaire envoyé en relecture"
    );
    if (ok) setCounts({});
  }
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-col gap-3 md:flex-row md:items-end">
        <Select label="Origine comptée" value={originId} onChange={(e) => setOriginId(e.target.value)} options={origins.map((o) => ({ value: o.id, label: o.name }))} className="md:w-72" />
        <SearchInput aria-label="Rechercher un livre à compter" placeholder="Titre, ISBN…" value={q} onChange={(e) => setQ(e.target.value)} className="md:flex-1" />
      </div>
      <p className="text-sm text-ink-muted">Saisissez les quantités comptées. Seuls les livres comptés sont pris en compte ; chaque écart devient un ajustement « Inventaire »{canManage ? "." : ", appliqué après relecture."}</p>
      <DataTable
        data={rows}
        columns={[
          { header: "Livre", primary: true, accessor: (r) => <BookTitle title={r.title} series={r.series} volume={r.volume} /> },
          { header: "Attendu", align: "right", accessor: (r) => r.expected },
          {
            header: "Compté",
            accessor: (r) => (
              <Input label={`Quantité comptée de ${bookFullTitle(r)}`} hideLabel inputMode="numeric" className="w-24" value={counts[r.id] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [r.id]: e.target.value.replace(/\D/g, "") }))} />
            ),
          },
          { header: "Écart", align: "right", accessor: (r) => (r.gap === null ? "" : r.gap > 0 ? `+${r.gap}` : r.gap) },
        ]}
        emptyState={<EmptyState size="sm" title="Aucun livre à compter" />}
      />
      <div className="flex justify-end">
        <Button variant="primary" onClick={submit} disabled={busy || !originId || filled.length === 0}>
          {busy ? "Envoi…" : `Valider l'inventaire (${filled.length} compté${filled.length > 1 ? "s" : ""}, ${gaps} écart${gaps > 1 ? "s" : ""})`}
        </Button>
      </div>
    </div>
  );
}
