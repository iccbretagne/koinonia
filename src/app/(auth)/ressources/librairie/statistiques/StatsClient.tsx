"use client";

import { useMemo, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Download, Printer } from "lucide-react";
import Button from "@/components/ui/Button";
import { buttonClasses } from "@/components/ui/button-classes";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import FilterChip from "@/components/ui/FilterChip";
import Input from "@/components/ui/Input";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import type { BookshopDashboardView, BookshopStatsView } from "@/modules/bookshop";
import { applyFilters, buildRows, context, type Filters } from "./_dashboard";
import Overview from "./Overview";
import Studio from "./Studio";
import { euro } from "../_components/useBookshopApi";

const fmt = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("fr-FR", { day: "numeric", month: "short", year: "numeric" });

function Section({ title, children }: { readonly title: string; readonly children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-2 break-inside-avoid">
      <h2 className="font-display text-lg font-semibold text-ink">{title}</h2>
      {children}
    </section>
  );
}

type Bucket = BookshopStatsView["byMethod"][number];
function Buckets({ rows, label }: { readonly rows: Bucket[]; readonly label: string }) {
  return (
    <DataTable
      data={rows.map((r) => ({ ...r, id: r.key }))}
      columns={[
        { header: label, primary: true, accessor: (r) => r.label },
        { header: "Ventes", align: "right", accessor: (r) => r.count },
        { header: "Montant", align: "right", accessor: (r) => euro(r.revenue) },
      ]}
      emptyState={<EmptyState size="sm" title="Aucune donnée" />}
    />
  );
}

/** Raccourcis de période (lot 8a), à partir du jour de Paris fourni par le serveur. */
function shortcuts(today: string, firstSaleDay: string | null) {
  const d = new Date(`${today}T12:00:00Z`);
  const month = `${today.slice(0, 7)}-01`;
  d.setUTCFullYear(d.getUTCFullYear() - 1);
  d.setUTCDate(d.getUTCDate() + 1);
  const year = d.toISOString().slice(0, 10);
  return [
    { label: "Ce mois", from: month, to: today },
    { label: "12 derniers mois", from: year, to: today },
    ...(firstSaleDay ? [{ label: "Depuis le début", from: firstSaleDay, to: today }] : []),
  ];
}

type View = "ensemble" | "studio" | "tableaux";

export default function StatsClient({ stats, dashboard, today }: { readonly stats: BookshopStatsView; readonly dashboard: BookshopDashboardView; readonly today: string }) {
  const [view, setView] = useState<View>("ensemble");
  const [filters, setFilters] = useState<Filters>({});
  const [explode, setExplode] = useState(false);
  const ctx = useMemo(() => context(dashboard), [dashboard]);
  const rows = useMemo(() => buildRows(dashboard, explode), [dashboard, explode]);
  const filtered = useMemo(() => applyFilters(rows, filters, ctx), [rows, filters, ctx]);
  const router = useRouter();
  const pathname = usePathname();
  const [from, setFrom] = useState(stats.period.from);
  const [to, setTo] = useState(stats.period.to);
  const query = `du=${stats.period.from}&au=${stats.period.to}`;
  const go = (du: string, au: string) => {
    setFrom(du);
    setTo(au);
    router.push(`${pathname}?du=${du}&au=${au}`);
  };
  return (
    <div className="flex flex-col gap-6">
      <div role="group" aria-label="Périodes" className="flex flex-wrap gap-2 print:hidden">
        {shortcuts(today, stats.firstSaleDay).map((p) => (
          <FilterChip key={p.label} pressed={stats.period.from === p.from && stats.period.to === p.to} onClick={() => go(p.from, p.to)}>
            {p.label}
          </FilterChip>
        ))}
      </div>
      <form
        className="flex flex-wrap items-end gap-3 print:hidden"
        onSubmit={(e) => {
          e.preventDefault();
          router.push(`${pathname}?du=${from}&au=${to}`);
        }}
      >
        <Input label="Du" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        <Input label="Au" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        <Button type="submit" variant="secondary" disabled={!from || !to || from > to}>
          Afficher
        </Button>
        <a href={`/api/bookshop/stats/export?${query}`} className={buttonClasses("ghost", "md")}>
          <Download aria-hidden="true" className="size-4" /> Export tableur
        </a>
        <Button
          variant="ghost"
          onClick={() => {
            // Le rapport A4 imprime les tableaux, comme le « Bilan périodique » d'eLib.
            setView("tableaux");
            setTimeout(() => window.print(), 50);
          }}
        >
          <Printer aria-hidden="true" className="size-4" /> Rapport A4
        </Button>
      </form>
      <p className="hidden text-lg font-semibold text-ink print:block">
        Librairie — du {fmt(stats.period.from)} au {fmt(stats.period.to)}
      </p>

      <Tabs
        ariaLabel="Vues des statistiques"
        idBase="bookshop-stats"
        value={view}
        onChange={setView}
        className="print:hidden"
        tabs={[
          { value: "ensemble", label: "Vue d'ensemble" },
          { value: "studio", label: "Data Studio" },
          { value: "tableaux", label: "Tableaux" },
        ]}
      />
      <TabPanel idBase="bookshop-stats" value={view}>
        {view === "ensemble" && <Overview ctx={ctx} rows={rows} filters={filters} setFilters={setFilters} explode={explode} setExplode={setExplode} />}
        {view === "studio" && <Studio ctx={ctx} rows={filtered} period={dashboard.period} />}
        {view === "tableaux" && <Tables stats={stats} />}
      </TabPanel>
    </div>
  );
}

function Tables({ stats }: { readonly stats: BookshopStatsView }) {
  const s = stats.summary;
  return (
    <div className="flex flex-col gap-6">
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ["Chiffre d'affaires net", euro(s.revenue)],
          ["Ventes", String(s.sales)],
          ["Panier moyen", euro(s.basket)],
          ["Avoirs", euro(s.refunds)],
        ].map(([k, v]) => (
          <div key={k} className="rounded-card border border-line bg-surface p-4">
            <dt className="text-sm text-ink-muted">{k}</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      <Section title="Meilleures ventes">
        <DataTable
          data={stats.books.slice(0, 20).map((b) => ({ ...b, id: b.bookId }))}
          columns={[
            { header: "Titre", primary: true, accessor: (b) => b.title },
            { header: "Code", accessor: (b) => b.code ?? "", hideOnMobile: true },
            { header: "Exemplaires", align: "right", accessor: (b) => b.quantity },
            { header: "CA", align: "right", accessor: (b) => euro(b.revenue) },
          ]}
          emptyState={<EmptyState size="sm" title="Aucune vente sur la période" />}
        />
      </Section>

      <div className="grid gap-6 md:grid-cols-2">
        <Section title="Par jour">
          <Buckets rows={stats.byDay.map((d) => ({ ...d, label: fmt(d.key) }))} label="Jour" />
        </Section>
        <Section title="Par moyen de paiement">
          <Buckets rows={stats.byMethod} label="Moyen" />
        </Section>
      </div>

      <Section title="Par origine">
        <DataTable
          data={stats.byOrigin.map((o) => ({ ...o, id: o.originId }))}
          columns={[
            { header: "Origine", primary: true, accessor: (o) => o.name },
            { header: "Exemplaires", align: "right", accessor: (o) => o.quantity },
            { header: "CA", align: "right", accessor: (o) => euro(o.revenue) },
            { header: "Part due", align: "right", accessor: (o) => euro(o.due) },
          ]}
          emptyState={<EmptyState size="sm" title="Aucune vente sur la période" />}
        />
      </Section>

      <div className="grid gap-6 md:grid-cols-3">
        <Section title="Genre">
          <Buckets rows={stats.typology.gender} label="Genre" />
        </Section>
        <Section title="Tranche d'âge">
          <Buckets rows={stats.typology.age} label="Âge" />
        </Section>
        <Section title="STAR">
          <Buckets rows={stats.typology.star} label="STAR" />
        </Section>
      </div>

      <Section title={`Stock dormant (aucune vente depuis ${stats.dormantDays} jours)`}>
        <DataTable
          data={stats.dormant.map((d) => ({ ...d, id: d.bookId }))}
          columns={[
            { header: "Titre", primary: true, accessor: (d) => d.title },
            { header: "Code", accessor: (d) => d.code ?? "", hideOnMobile: true },
            { header: "En stock", align: "right", accessor: (d) => d.stock },
          ]}
          emptyState={<EmptyState size="sm" title="Aucun livre dormant" />}
        />
      </Section>
    </div>
  );
}
