"use client";

import { useMemo, useState } from "react";
import { Package } from "lucide-react";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import SearchInput from "@/components/ui/SearchInput";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import Textarea from "@/components/ui/Textarea";
import { ADJUSTMENT_REASONS, ADJUSTMENT_REASON_LABEL } from "@/modules/bookshop/schemas";
import type { BookshopOriginView } from "@/modules/bookshop";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

type Tab = "stock" | "receipts" | "adjustments" | "inventory";

interface StockRow {
  bookId: string;
  code: string | null;
  title: string;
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
  adjustments,
  books,
  canWrite,
  canManage,
}: {
  readonly stock: StockRow[];
  readonly origins: BookshopOriginView[];
  readonly receipts: ReceiptRow[];
  readonly adjustments: AdjustmentRow[];
  readonly books: BookRef[];
  readonly canWrite: boolean;
  readonly canManage: boolean;
}) {
  const [tab, setTab] = useState<Tab>("stock");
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
        {tab === "receipts" && <ReceiptsTab receipts={receipts} origins={origins} books={books} canWrite={canWrite} />}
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
    const n = q.trim().toLowerCase();
    return stock
      .filter((s) => s.active || s.total !== 0)
      .filter((s) => (!lowOnly || s.low) && (!n || s.title.toLowerCase().includes(n) || (s.author ?? "").toLowerCase().includes(n) || (s.code ?? "").toLowerCase().includes(n)))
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
          { header: "Livre", primary: true, accessor: (s) => <span className="font-semibold text-ink">{s.title}</span> },
          { header: "Par origine", accessor: (s) => (s.isPack ? "Pack (selon ses livres)" : s.byOrigin.map((o) => `${o.name} : ${o.quantity}`).join(" · ") || "—"), hideOnMobile: true },
          { header: "En stock", align: "right", accessor: (s) => s.total },
          { header: "", accessor: (s) => (s.low ? <StatusChip tone="warning">Stock faible</StatusChip> : null) },
        ]}
        emptyState={<EmptyState icon={Package} size="sm" title={stock.length ? "Aucun livre pour ce filtre" : "Aucun livre au catalogue"} />}
      />
    </div>
  );
}

function ReceiptsTab({ receipts, origins, books, canWrite }: { readonly receipts: ReceiptRow[]; readonly origins: BookshopOriginView[]; readonly books: BookRef[]; readonly canWrite: boolean }) {
  const { call, busy } = useBookshopApi();
  const usable = origins.filter((o) => !o.archived);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ bookId: "", originId: usable[0]?.id ?? "", date: today(), quantity: "", unitCost: "", note: "" });
  async function submit() {
    const ok = await call(
      "/api/bookshop/receipts",
      {
        method: "POST",
        json: { bookId: form.bookId, originId: form.originId, date: form.date, quantity: Number(form.quantity), unitCost: form.unitCost ? Number(form.unitCost.replace(",", ".")) : null, note: form.note || null },
      },
      "Réception enregistrée"
    );
    if (ok) {
      setForm((f) => ({ ...f, bookId: "", quantity: "", unitCost: "", note: "" }));
      setOpen(false);
    }
  }
  return (
    <div className="flex flex-col gap-3">
      {canWrite && (
        <div>
          <Button variant="primary" onClick={() => setOpen(true)} disabled={!usable.length || !books.length}>
            Nouvelle réception
          </Button>
          {!usable.length && <p className="mt-2 text-sm text-ink-muted">Déclarez d&apos;abord une origine de stock dans les paramètres.</p>}
        </div>
      )}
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
        emptyState={<EmptyState size="sm" title="Aucune réception" />}
      />
      <Modal open={open} onClose={() => setOpen(false)} title="Nouvelle réception">
        <div className="flex flex-col gap-4">
          <Select label="Livre" value={form.bookId} onChange={(e) => setForm({ ...form, bookId: e.target.value })} options={books.filter((b) => b.active).map((b) => ({ value: b.id, label: b.code ? `${b.title} (${b.code})` : b.title }))} placeholder="Choisir…" />
          <Select label="Origine" value={form.originId} onChange={(e) => setForm({ ...form, originId: e.target.value })} options={usable.map((o) => ({ value: o.id, label: `${o.name} — ${o.reversePct} % dû à l'origine` }))} />
          <div className="grid gap-4 md:grid-cols-3">
            <Input label="Date" type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} />
            <Input label="Quantité" inputMode="numeric" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            <Input label="Coût unitaire (€)" inputMode="decimal" value={form.unitCost} onChange={(e) => setForm({ ...form, unitCost: e.target.value })} hint="Facultatif" />
          </div>
          <Textarea label="Note" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} rows={2} />
          <p className="text-sm text-ink-muted">Une réception ne se modifie plus : une erreur se corrige ensuite par un ajustement.</p>
          <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>
              Annuler
            </Button>
            <Button variant="primary" onClick={submit} disabled={busy || !form.bookId || !form.originId || !(Number(form.quantity) > 0)}>
              {busy ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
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
    .filter((s) => !q.trim() || s.title.toLowerCase().includes(q.trim().toLowerCase()) || (s.code ?? "").includes(q.trim()))
    .map((s) => {
      const expected = s.byOrigin.find((o) => o.originId === originId)?.quantity ?? 0;
      const raw = counts[s.bookId];
      const counted = raw === undefined || raw === "" ? null : Number(raw);
      return { id: s.bookId, title: s.title, expected, counted, gap: counted === null || Number.isNaN(counted) ? null : counted - expected };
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
          { header: "Livre", primary: true, accessor: (r) => r.title },
          { header: "Attendu", align: "right", accessor: (r) => r.expected },
          {
            header: "Compté",
            accessor: (r) => (
              <Input label={`Quantité comptée de ${r.title}`} hideLabel inputMode="numeric" className="w-24" value={counts[r.id] ?? ""} onChange={(e) => setCounts((c) => ({ ...c, [r.id]: e.target.value.replace(/\D/g, "") }))} />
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
