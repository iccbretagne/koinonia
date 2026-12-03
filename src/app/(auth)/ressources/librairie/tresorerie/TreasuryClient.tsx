"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import Button from "@/components/ui/Button";
import ConfirmModal from "@/components/ui/ConfirmModal";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import IconButton from "@/components/ui/IconButton";
import Input from "@/components/ui/Input";
import Modal from "@/components/ui/Modal";
import Select from "@/components/ui/Select";
import StatusChip from "@/components/ui/StatusChip";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import Textarea from "@/components/ui/Textarea";
import type { BookshopTreasuryView } from "@/modules/bookshop";
import { CASH_CHANNELS, CASH_CHANNEL_LABEL, MOVEMENT_TYPES, MOVEMENT_TYPE_LABEL, PAYMENT_METHOD_LABEL, SETTLEMENT_METHODS } from "@/modules/bookshop/schemas";
import { useBookshopWritable, WriteGate } from "../_components/BookshopMode";
import { euro, useBookshopApi } from "../_components/useBookshopApi";

type Account = { id: string; name: string };
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });
const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { weekday: "short", day: "numeric", month: "short", year: "numeric" });
const amount = (v: string) => Number(v.replace(",", ".").replace(/\s/g, ""));

const TABS = [
  { value: "origines", label: "Dû aux origines" },
  { value: "caisse", label: "Caisse" },
  { value: "journees", label: "Journées" },
];

export default function TreasuryClient({ data, accounts }: { readonly data: BookshopTreasuryView; readonly accounts: Account[] }) {
  const { call, busy } = useBookshopApi();
  const writable = useBookshopWritable();
  const [tab, setTab] = useState("origines");
  const [settling, setSettling] = useState<{ id: string; name: string; remaining: number } | null>(null);
  const [moving, setMoving] = useState(false);
  const [syncing, setSyncing] = useState<BookshopTreasuryView["days"][number] | null>(null);
  const [removing, setRemoving] = useState<{ url: string; what: string } | null>(null);
  const other = Object.entries(data.otherPayments).filter(([, v]) => v);
  return (
    <div className="flex flex-col gap-6">
      <section className="grid gap-3 md:grid-cols-3" aria-label="Soldes">
        {CASH_CHANNELS.map((ch) => (
          <div key={ch} className="rounded-card border border-line bg-surface p-4">
            <p className="text-sm text-ink-muted">{CASH_CHANNEL_LABEL[ch]} de la librairie</p>
            <p className={`font-display text-2xl font-semibold tabular-nums ${data.balances[ch] < 0 ? "text-danger" : "text-ink"}`}>{euro(data.balances[ch])}</p>
          </div>
        ))}
        <div className="rounded-card border border-line bg-surface p-4">
          <p className="text-sm text-ink-muted">Encaissé hors librairie</p>
          <p className="text-sm text-ink">{other.length ? other.map(([m, v]) => `${PAYMENT_METHOD_LABEL[m as keyof typeof PAYMENT_METHOD_LABEL]} ${euro(v)}`).join(" · ") : "—"}</p>
        </div>
      </section>

      <Tabs tabs={TABS} value={tab} onChange={setTab} idBase="bookshop-treasury" ariaLabel="Trésorerie" />

      {tab === "origines" && (
      <TabPanel idBase="bookshop-treasury" value="origines">
        <div className="flex flex-col gap-4">
          <DataTable
            data={data.origins}
            columns={[
              { header: "Origine", primary: true, accessor: (o) => o.name },
              { header: "Dû (ventes)", align: "right", accessor: (o) => euro(o.due) },
              { header: "Reversé", align: "right", accessor: (o) => euro(o.settled) },
              { header: "Reste dû", align: "right", accessor: (o) => <strong className={o.remaining > 0 ? "text-ink" : "text-ink-muted"}>{euro(o.remaining)}</strong> },
            ]}
            actions={
              writable
                ? (o) => (
                    <Button size="sm" variant="secondary" onClick={() => setSettling(o)}>
                      Reverser
                    </Button>
                  )
                : undefined
            }
            emptyState={<EmptyState size="sm" title="Aucune origine" />}
          />
          <h2 className="font-display text-lg font-semibold text-ink">Reversements</h2>
          <DataTable
            data={data.settlements}
            columns={[
              { header: "Date", accessor: (s) => fmt(s.date) },
              { header: "Origine", primary: true, accessor: (s) => s.origin.name },
              { header: "Montant", align: "right", accessor: (s) => euro(s.amount) },
              { header: "Payé depuis", accessor: (s) => s.treasuryAccount ?? `Caisse de la librairie (${PAYMENT_METHOD_LABEL[s.method]})`, hideOnMobile: true },
              { header: "Note", accessor: (s) => s.note ?? "", hideOnMobile: true },
            ]}
            actions={writable ? (s) => <IconButton icon={Trash2} aria-label={`Supprimer le reversement du ${fmt(s.date)}`} size="sm" disabled={busy} onClick={() => setRemoving({ url: `/api/bookshop/settlements/${s.id}`, what: "ce reversement" })} /> : undefined}
            emptyState={<EmptyState size="sm" title="Aucun reversement" />}
          />
        </div>
      </TabPanel>
      )}

      {tab === "caisse" && (
      <TabPanel idBase="bookshop-treasury" value="caisse">
        <div className="flex flex-col gap-4">
          <div>
            <WriteGate>
              <Button variant="primary" onClick={() => setMoving(true)}>
                Remise ou apport
              </Button>
            </WriteGate>
          </div>
          <p className="text-sm text-ink-muted">Le solde compte les ventes (avoirs déduits), les écarts de clôture, les apports, moins les remises et les reversements payés depuis la caisse. Une remise sur un compte de l&apos;église apparaît dans sa trésorerie.</p>
          <DataTable
            data={data.movements}
            columns={[
              { header: "Date", accessor: (m) => fmt(m.date) },
              { header: "Mouvement", primary: true, accessor: (m) => <StatusChip tone={m.type === "REMIT" ? "warning" : "info"}>{MOVEMENT_TYPE_LABEL[m.type]}</StatusChip> },
              { header: "Canal", accessor: (m) => CASH_CHANNEL_LABEL[m.channel] },
              { header: "Montant", align: "right", accessor: (m) => euro(m.amount) },
              { header: "Remis sur", accessor: (m) => m.treasuryAccount ?? "—", hideOnMobile: true },
              { header: "Note", accessor: (m) => m.note ?? "", hideOnMobile: true },
            ]}
            actions={writable ? (m) => <IconButton icon={Trash2} aria-label={`Supprimer le mouvement du ${fmt(m.date)}`} size="sm" disabled={busy} onClick={() => setRemoving({ url: `/api/bookshop/cash-movements/${m.id}`, what: "ce mouvement" })} /> : undefined}
            emptyState={<EmptyState size="sm" title="Aucun mouvement" />}
          />
        </div>
      </TabPanel>
      )}

      {tab === "journees" && (
      <TabPanel idBase="bookshop-treasury" value="journees">
        <DataTable
          data={data.days.map((d) => ({ ...d, id: d.date }))}
          columns={[
            { header: "Jour", primary: true, accessor: (d) => fmt(d.date) },
            { header: "Ventes", align: "right", accessor: (d) => d.count },
            { header: "Recette", align: "right", accessor: (d) => euro(d.revenue) },
            { header: "Règlements", hideOnMobile: true, accessor: (d) => Object.entries(d.byMethod).map(([m, v]) => `${PAYMENT_METHOD_LABEL[m as keyof typeof PAYMENT_METHOD_LABEL]} ${euro(v ?? 0)}`).join(" · ") },
            {
              header: "Metanoia",
              accessor: (d) =>
                d.sync ? (
                  d.sync.externalUrl ? (
                    <a href={d.sync.externalUrl} target="_blank" rel="noopener noreferrer" className="text-brand-text underline">
                      {d.sync.externalRef ?? "Ouvrir"}
                    </a>
                  ) : (
                    (d.sync.externalRef ?? "Noté")
                  )
                ) : (
                  <span className="text-ink-muted">—</span>
                ),
            },
          ]}
          actions={
            writable
              ? (d) => (
                  <Button size="sm" variant="ghost" onClick={() => setSyncing(d)}>
                    Lien Metanoia
                  </Button>
                )
              : undefined
          }
          emptyState={<EmptyState size="sm" title="Aucune vente sur les 60 derniers jours" />}
        />
      </TabPanel>
      )}

      {settling && <SettleModal origin={settling} accounts={accounts} onClose={() => setSettling(null)} />}
      {moving && <MovementModal accounts={accounts} onClose={() => setMoving(false)} />}
      {syncing && <SyncModal day={syncing} onClose={() => setSyncing(null)} />}
      <ConfirmModal
        open={!!removing}
        title="Supprimer"
        message={`Supprimer ${removing?.what ?? ""} ? La suppression est journalisée ; une ligne reprise par la trésorerie de l'église en disparaît aussi.`}
        variant="danger"
        confirmLabel="Supprimer"
        confirming={busy}
        onCancel={() => setRemoving(null)}
        onConfirm={async () => {
          if (removing && (await call(removing.url, { method: "DELETE" }, "Supprimé"))) setRemoving(null);
        }}
      />
    </div>
  );
}

function AccountSelect({ accounts, value, onChange, label, none }: { readonly accounts: Account[]; readonly value: string; readonly onChange: (v: string) => void; readonly label: string; readonly none: string }) {
  if (!accounts.length) return null;
  return <Select label={label} value={value} onChange={(e) => onChange(e.target.value)} placeholder={none} options={accounts.map((a) => ({ value: a.id, label: a.name }))} hint="Le mouvement apparaît alors dans la trésorerie de l'église." />;
}

function SettleModal({ origin, accounts, onClose }: { readonly origin: { id: string; name: string; remaining: number }; readonly accounts: Account[]; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [date, setDate] = useState(today());
  const [value, setValue] = useState(origin.remaining > 0 ? origin.remaining.toFixed(2) : "");
  const [method, setMethod] = useState<(typeof SETTLEMENT_METHODS)[number]>("TRANSFER");
  const [account, setAccount] = useState("");
  const [note, setNote] = useState("");
  const a = amount(value);
  return (
    <Modal open onClose={onClose} title={`Reverser à ${origin.name}`}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">Reste dû : {euro(origin.remaining)}</p>
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Montant (€)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        <Select label="Moyen" value={method} onChange={(e) => setMethod(e.target.value as typeof method)} options={SETTLEMENT_METHODS.map((m) => ({ value: m, label: PAYMENT_METHOD_LABEL[m] }))} />
        <AccountSelect accounts={accounts} value={account} onChange={setAccount} label="Payé depuis" none="La caisse de la librairie" />
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy || !(a > 0) || !date}
            onClick={async () => {
              if (await call("/api/bookshop/settlements", { method: "POST", json: { originId: origin.id, date, amount: a, method, treasuryAccountId: account || null, note: note || null } }, "Reversement enregistré")) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function MovementModal({ accounts, onClose }: { readonly accounts: Account[]; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [date, setDate] = useState(today());
  const [type, setType] = useState<(typeof MOVEMENT_TYPES)[number]>("REMIT");
  const [channel, setChannel] = useState<(typeof CASH_CHANNELS)[number]>("CASH");
  const [value, setValue] = useState("");
  const [account, setAccount] = useState("");
  const [note, setNote] = useState("");
  const a = amount(value);
  return (
    <Modal open onClose={onClose} title="Remise ou apport">
      <div className="flex flex-col gap-4">
        <Select label="Mouvement" value={type} onChange={(e) => setType(e.target.value as typeof type)} options={MOVEMENT_TYPES.map((t) => ({ value: t, label: t === "REMIT" ? "Remise (dépôt en banque, remise à l'église)" : "Apport (fond de caisse)" }))} />
        <Select label="Canal" value={channel} onChange={(e) => setChannel(e.target.value as typeof channel)} options={CASH_CHANNELS.map((c) => ({ value: c, label: CASH_CHANNEL_LABEL[c] }))} />
        <Input label="Date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <Input label="Montant (€)" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        {type === "REMIT" && <AccountSelect accounts={accounts} value={account} onChange={setAccount} label="Remis sur" none="Hors trésorerie de l'église (banque…)" />}
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy || !(a > 0) || !date}
            onClick={async () => {
              if (await call("/api/bookshop/cash-movements", { method: "POST", json: { date, type, channel, amount: a, treasuryAccountId: type === "REMIT" ? account || null : null, note: note || null } }, "Mouvement enregistré")) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function SyncModal({ day, onClose }: { readonly day: BookshopTreasuryView["days"][number]; readonly onClose: () => void }) {
  const { call, busy } = useBookshopApi();
  const [ref, setRef] = useState(day.sync?.externalRef ?? "");
  const [url, setUrl] = useState(day.sync?.externalUrl ?? "");
  const [note, setNote] = useState(day.sync?.note ?? "");
  return (
    <Modal open onClose={onClose} title={`Metanoia — ${fmt(day.date)}`}>
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">Recette du jour : {euro(day.revenue)}. Notez la vente correspondante saisie dans Metanoia ; laissez tout vide pour retirer le lien.</p>
        <Input label="Référence de la vente" value={ref} onChange={(e) => setRef(e.target.value)} />
        <Input label="Adresse (https)" type="url" value={url} onChange={(e) => setUrl(e.target.value)} />
        <Textarea label="Note" value={note} onChange={(e) => setNote(e.target.value)} rows={2} />
        <div className="flex flex-col-reverse gap-2 md:flex-row md:justify-end">
          <Button variant="secondary" onClick={onClose}>
            Annuler
          </Button>
          <Button
            variant="primary"
            disabled={busy}
            onClick={async () => {
              if (await call(`/api/bookshop/daily-sync/${day.date}`, { method: "PUT", json: { externalRef: ref || null, externalUrl: url || null, note: note || null } }, "Lien enregistré")) onClose();
            }}
          >
            {busy ? "Enregistrement…" : "Enregistrer"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
