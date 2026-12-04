"use client";

import { useMemo, useState } from "react";
import { X } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, ErrorBar, Line, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import Button from "@/components/ui/Button";
import DataTable from "@/components/ui/DataTable";
import EmptyState from "@/components/ui/EmptyState";
import FilterChip from "@/components/ui/FilterChip";
import SegmentedControl from "@/components/ui/SegmentedControl";
import Select from "@/components/ui/Select";
import Switch from "@/components/ui/Switch";
import BookCover from "@/components/bookshop/BookCover";
import {
  applyFilters,
  autoGranularity,
  breakdown,
  DIMENSIONS,
  evolution,
  kpis,
  labelOf,
  lowStock,
  restockPulse,
  type Context,
  type Dim,
  type Filters,
  type Granularity,
  type Row,
  type Slice,
} from "./_dashboard";

/** Couleur d'une série : suit l'entité (rang fixe de l'origine), jamais son classement. */
export const seriesColor = (i: number) => `var(--series-${(i % 8) + 1})`;
export const money = (cents: number) => (cents / 100).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const moneyShort = (cents: number) => (cents / 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 }) + " €";
const pct = (v: number) => `${Math.round(v * 100)} %`;
const axisTick = { fontSize: 12, fill: "var(--ink-muted)" };
const tooltipStyle = { background: "var(--surface)", border: "1px solid var(--line)", borderRadius: 8, color: "var(--ink)", fontSize: 13 };

function Card({ title, hint, children, className = "" }: { readonly title: string; readonly hint?: string; readonly children: React.ReactNode; readonly className?: string }) {
  return (
    <section className={`flex min-w-0 flex-col gap-3 rounded-card border border-line bg-surface p-4 ${className}`}>
      <header>
        <h2 className="font-display text-base font-semibold text-ink">{title}</h2>
        {hint && <p className="text-sm text-ink-muted">{hint}</p>}
      </header>
      {children}
    </section>
  );
}

/**
 * Répartition cliquable (blocs « Qui repart avec un livre ? », « Comment ça règle »…) : une ligne
 * par valeur, barre proportionnelle, part des tickets, exemplaires et montant. Cliquer filtre tout
 * le tableau de bord ; recliquer retire le filtre.
 */
function ShareList({ slices, dim, selected, onPick, limit }: { readonly slices: Slice[]; readonly dim: Dim; readonly selected?: string; readonly onPick: (dim: Dim, key: string) => void; readonly limit?: number }) {
  const [all, setAll] = useState(false);
  const tickets = slices.reduce((a, s) => a + s.tickets, 0);
  const max = Math.max(1, ...slices.map((s) => s.revenue));
  const shown = limit && !all ? slices.slice(0, limit) : slices;
  if (!slices.length) return <EmptyState size="sm" title="Aucune vente" />;
  return (
    <div className="flex flex-col gap-1">
      <ul className="flex flex-col gap-1">
        {shown.map((s) => {
          const active = selected === s.key;
          return (
            <li key={s.key}>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => onPick(dim, s.key)}
                className={`flex w-full min-h-11 cursor-pointer flex-col gap-1 rounded-control px-2 py-1.5 text-left transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus ${active ? "bg-brand-soft" : ""}`}
              >
                <span className="flex w-full items-baseline justify-between gap-2 text-sm">
                  <span className="min-w-0 truncate font-medium text-ink">{s.label}</span>
                  <span className="shrink-0 tabular-nums text-ink">{money(s.revenue)}</span>
                </span>
                <span className="h-2 w-full overflow-hidden rounded-full bg-surface-sunken" aria-hidden="true">
                  <span className="block h-full rounded-full" style={{ width: `${Math.max(2, (Math.max(0, s.revenue) / max) * 100)}%`, background: "var(--series-1)" }} />
                </span>
                <span className="text-xs tabular-nums text-ink-muted">
                  {tickets ? pct(s.tickets / tickets) : "0 %"} des tickets · {s.qty} ex.
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {limit && slices.length > limit && (
        <Button variant="ghost" size="sm" onClick={() => setAll((v) => !v)}>
          {all ? "Réduire" : `Voir tout (${slices.length})`}
        </Button>
      )}
    </div>
  );
}

export default function Overview({
  ctx,
  rows,
  filters,
  setFilters,
  explode,
  setExplode,
}: {
  readonly ctx: Context;
  readonly rows: Row[];
  readonly filters: Filters;
  readonly setFilters: (f: Filters) => void;
  readonly explode: boolean;
  readonly setExplode: (v: boolean) => void;
}) {
  const data = ctx.data;
  const [gran, setGran] = useState<"auto" | Granularity>("auto");
  const [allBooks, setAllBooks] = useState(false);
  const g = gran === "auto" ? autoGranularity(data.period.from, data.period.to) : gran;
  const filtered = useMemo(() => applyFilters(rows, filters, ctx), [rows, filters, ctx]);
  /** Lignes d'un bloc : tous les filtres sauf le sien, pour garder ses autres tranches visibles. */
  const blockRows = (dim: Dim) => applyFilters(rows, filters, ctx, dim);
  const pick = (dim: Dim, key: string) => setFilters({ ...filters, [dim]: filters[dim] === key ? undefined : key });
  const k = kpis(filtered, data);
  const evo = useMemo(() => evolution(filtered, data, g), [filtered, data, g]);
  const originIndex = new Map(data.origins.map((o, i) => [o.id, i]));
  const originsUsed = data.origins.filter((o) => evo.buckets.some((b) => b.byOrigin[o.id]));
  const chart = [
    ...evo.buckets.map((b) => ({ label: b.label, ...Object.fromEntries(originsUsed.map((o) => [o.id, b.byOrigin[o.id] ?? 0])), trend: b.trend })),
    ...(evo.forecast ? [{ label: evo.forecast.label, forecast: evo.forecast.revenue, range: [evo.forecast.revenue - evo.forecast.low, evo.forecast.high - evo.forecast.revenue] }] : []),
  ];
  const stockChart = evo.buckets.filter((b) => b.stockValue !== null).map((b) => ({ label: b.label, value: b.stockValue, units: b.stockUnits }));
  const byOrigin = breakdown(blockRows("origin"), "origin", ctx);
  const books = breakdown(filtered, "book", ctx);
  const weekdays = breakdown(blockRows("weekday"), "weekday", ctx);
  const pulse = restockPulse(data);
  const low = lowStock(data);
  const moments = breakdown(rows, "moment", ctx);
  const active = (Object.entries(filters) as [Dim, string | undefined][]).filter((e): e is [Dim, string] => e[1] !== undefined);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3 print:hidden">
        <div className="w-full sm:w-60">
          <Select
            label="Moment"
            value={filters.moment ?? ""}
            onChange={(e) => setFilters({ ...filters, moment: e.target.value || undefined })}
            placeholder="Tous les moments"
            options={moments.map((m) => ({ value: m.key, label: m.label }))}
          />
        </div>
        <SegmentedControl
          label="Granularité"
          value={gran}
          onChange={setGran}
          size="sm"
          options={[
            { value: "auto", label: "Auto" },
            { value: "day", label: "Jour" },
            { value: "week", label: "Semaine" },
            { value: "month", label: "Mois" },
          ]}
        />
        <Switch label="Éclater les packs dans leurs livres" checked={explode} onChange={setExplode} />
      </div>

      {active.length > 0 && (
        <div role="group" aria-label="Filtres actifs" className="flex flex-wrap items-center gap-2">
          {active.map(([dim, key]) => (
            <FilterChip key={dim} pressed onClick={() => setFilters({ ...filters, [dim]: undefined })} aria-label={`Retirer le filtre ${DIMENSIONS[dim]} : ${labelOf(dim, key, ctx)}`}>
              {DIMENSIONS[dim]} : {labelOf(dim, key, ctx)} <X aria-hidden="true" className="size-4" />
            </FilterChip>
          ))}
          <Button variant="ghost" size="sm" onClick={() => setFilters({})}>
            Tout effacer
          </Button>
        </div>
      )}

      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        {[
          ["Chiffre d'affaires", money(k.revenue), `${k.sales} ventes · ${k.qty} ex.`],
          ["Part reversée", money(k.due), "due aux origines"],
          ["Marge nette église", money(k.margin), `${pct(k.marginRate)} du CA`],
          ["Stock valorisé", money(k.stockValue), `${k.stockUnits} ex. · ${k.lowStock} en alerte`],
          ["Panier moyen", money(k.basket), `${money(k.pricePerBook)} / livre · ${k.booksPerBasket.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ex. / panier`],
        ].map(([t, v, sub]) => (
          <div key={t} className="rounded-card border border-line bg-surface p-4 last:col-span-2 lg:last:col-span-1">
            <dt className="text-sm text-ink-muted">{t}</dt>
            <dd className="font-display text-2xl font-semibold tabular-nums text-ink">{v}</dd>
            <dd className="text-xs text-ink-muted">{sub}</dd>
          </div>
        ))}
      </dl>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Évolution du CA et prévision" hint={evo.forecast ? `Prévision : ${money(evo.forecast.revenue)} (${money(evo.forecast.low)} – ${money(evo.forecast.high)}) · ${evo.forecast.note}` : undefined} className="lg:col-span-2">
          {filtered.length === 0 ? (
            <EmptyState size="sm" title="Aucune vente sur la période" />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={260}>
                <ComposedChart data={chart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" />
                  <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={8} />
                  <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyShort} width={64} />
                  <Tooltip
                    contentStyle={tooltipStyle}
                    cursor={{ fill: "var(--surface-sunken)" }}
                    formatter={(v, name) => {
                      if (name === "range") return [null, null];
                      const label = name === "trend" ? "Tendance (3 périodes)" : name === "forecast" ? "Prévision" : (ctx.origins.get(String(name)) ?? String(name));
                      return [money(Number(v)), label];
                    }}
                  />
                  {originsUsed.map((o, i) => (
                    <Bar key={o.id} dataKey={o.id} stackId="ca" fill={seriesColor(originIndex.get(o.id)!)} stroke="var(--surface)" strokeWidth={1} radius={i === originsUsed.length - 1 ? [4, 4, 0, 0] : 0} />
                  ))}
                  <Bar dataKey="forecast" fill="var(--surface-sunken)" stroke="var(--ink-muted)" strokeDasharray="4 3" radius={[4, 4, 0, 0]}>
                    <ErrorBar dataKey="range" width={6} stroke="var(--ink-muted)" />
                  </Bar>
                  <Line dataKey="trend" type="monotone" stroke="var(--ink)" strokeWidth={2} strokeDasharray="6 4" dot={false} />
                </ComposedChart>
              </ResponsiveContainer>
              <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted" aria-label="Légende">
                {originsUsed.map((o) => (
                  <li key={o.id} className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ background: seriesColor(originIndex.get(o.id)!) }} /> {o.name}
                  </li>
                ))}
                <li className="flex items-center gap-1.5">
                  <span aria-hidden="true" className="h-0 w-4 border-t-2 border-dashed border-ink" /> Tendance pondérée
                </li>
                {evo.forecast && (
                  <li className="flex items-center gap-1.5">
                    <span aria-hidden="true" className="size-2.5 rounded-sm border border-dashed border-ink-muted bg-surface-sunken" /> Prévision et fourchette
                  </li>
                )}
              </ul>
            </>
          )}
        </Card>

        <Card title="Répartition par origine" hint="Cliquer une origine filtre le tableau de bord.">
          {byOrigin.length === 0 ? (
            <EmptyState size="sm" title="Aucune vente" />
          ) : (
            <>
              <ResponsiveContainer width="100%" height={180}>
                <PieChart>
                  <Pie data={byOrigin.map((o) => ({ ...o, value: Math.max(0, o.revenue) }))} dataKey="value" nameKey="label" innerRadius="58%" outerRadius="90%" paddingAngle={1} stroke="var(--surface)" strokeWidth={2} onClick={(d) => pick("origin", (d as unknown as Slice).key)} className="cursor-pointer">
                    {byOrigin.map((o) => (
                      <Cell key={o.key} fill={seriesColor(originIndex.get(o.key) ?? 0)} opacity={filters.origin && filters.origin !== o.key ? 0.35 : 1} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={tooltipStyle} formatter={(v) => money(Number(v))} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="flex flex-col gap-1">
                {byOrigin.map((o) => (
                  <li key={o.key}>
                    <button
                      type="button"
                      aria-pressed={filters.origin === o.key}
                      onClick={() => pick("origin", o.key)}
                      className={`flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-control px-2 text-left text-sm hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus ${filters.origin === o.key ? "bg-brand-soft" : ""}`}
                    >
                      <span aria-hidden="true" className="size-2.5 shrink-0 rounded-sm" style={{ background: seriesColor(originIndex.get(o.key) ?? 0) }} />
                      <span className="min-w-0 flex-1 truncate text-ink">{o.label}</span>
                      <span className="tabular-nums text-ink">{money(o.revenue)}</span>
                      <span className="w-20 text-right text-xs tabular-nums text-ink-muted">dû {money(o.due)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </Card>
      </div>

      {stockChart.length > 1 && (
        <Card title="Valeur du stock" hint="En fin de période, au prix de vente actuel (hors packs).">
          <ResponsiveContainer width="100%" height={140}>
            <AreaChart data={stockChart} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={8} />
              <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyShort} width={64} />
              <Tooltip contentStyle={tooltipStyle} formatter={(v, _n, item) => [`${money(Number(v))} · ${(item.payload as { units: number }).units} ex.`, "Stock"]} />
              <Area dataKey="value" type="monotone" stroke="var(--series-7)" strokeWidth={2} fill="var(--series-7)" fillOpacity={0.12} />
            </AreaChart>
          </ResponsiveContainer>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <Card title="Qui repart avec un livre ?">
          <ShareList slices={breakdown(blockRows("gender"), "gender", ctx)} dim="gender" selected={filters.gender} onPick={pick} />
        </Card>
        <Card title="À chaque âge sa lecture">
          <ShareList slices={breakdown(blockRows("age"), "age", ctx)} dim="age" selected={filters.age} onPick={pick} />
        </Card>
        <Card title="Serviteurs S.T.A.R.">
          <ShareList slices={breakdown(blockRows("star"), "star", ctx)} dim="star" selected={filters.star} onPick={pick} />
        </Card>
        <Card title="Comment ça règle au comptoir">
          <ShareList slices={breakdown(blockRows("payment"), "payment", ctx)} dim="payment" selected={filters.payment} onPick={pick} />
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card title="Ce qui inspire le plus" hint="Catégories">
          <ShareList slices={breakdown(blockRows("category"), "category", ctx)} dim="category" selected={filters.category} onPick={pick} limit={8} />
        </Card>
        <Card title="Maisons d'édition">
          <ShareList slices={breakdown(blockRows("publisher"), "publisher", ctx)} dim="publisher" selected={filters.publisher} onPick={pick} limit={8} />
        </Card>
        <Card title="Quand ça bouge le plus" hint="Moments de service">
          <ShareList slices={breakdown(blockRows("moment"), "moment", ctx)} dim="moment" selected={filters.moment} onPick={pick} />
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Les coups de cœur" hint={explode ? "Packs éclatés dans leurs livres." : "Un pack compte pour un."} className="lg:col-span-2">
          {books.length === 0 ? (
            <EmptyState size="sm" title="Aucune vente" />
          ) : (
            <>
              <ol className="grid grid-cols-3 gap-3">
                {books.slice(0, 3).map((b, i) => {
                  const book = ctx.books.get(b.key);
                  return (
                    <li key={b.key}>
                      <button
                        type="button"
                        aria-pressed={filters.book === b.key}
                        onClick={() => pick("book", b.key)}
                        className={`flex w-full cursor-pointer flex-col items-center gap-1 rounded-card p-2 text-center hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-focus ${filters.book === b.key ? "bg-brand-soft" : ""}`}
                      >
                        <span className="font-display text-sm font-semibold text-ink-muted">#{i + 1}</span>
                        <BookCover title={b.label} src={book?.cover ?? null} className="w-16 sm:w-20" />
                        <span className="line-clamp-2 text-sm font-medium text-ink">{b.label}</span>
                        <span className="text-xs tabular-nums text-ink-muted">
                          {b.qty} ex. · {money(b.revenue)}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
              {books.length > 3 && (
                <>
                  <Button variant="ghost" size="sm" onClick={() => setAllBooks((v) => !v)}>
                    {allBooks ? "Réduire" : `Voir tout (${books.length})`}
                  </Button>
                  {allBooks && <ShareList slices={books.slice(3)} dim="book" selected={filters.book} onPick={pick} />}
                </>
              )}
            </>
          )}
        </Card>
        <Card title="Le rythme de la semaine">
          {weekdays.length === 0 ? (
            <EmptyState size="sm" title="Aucune vente" />
          ) : (
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={[0, 1, 2, 3, 4, 5, 6].map((d) => weekdays.find((w) => w.key === String(d)) ?? { key: String(d), label: labelOf("weekday", String(d), ctx), revenue: 0, qty: 0, tickets: 0 })} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" />
                <XAxis dataKey="label" tick={axisTick} tickLine={false} axisLine={{ stroke: "var(--line)" }} tickFormatter={(l: string) => l.slice(0, 3)} />
                <YAxis tick={axisTick} tickLine={false} axisLine={false} tickFormatter={moneyShort} width={56} />
                <Tooltip contentStyle={tooltipStyle} cursor={{ fill: "var(--surface-sunken)" }} formatter={(v, _n, item) => [`${money(Number(v))} · ${(item.payload as Slice).tickets} tickets`, "CA"]} />
                <Bar dataKey="revenue" radius={[4, 4, 0, 0]} onClick={(d) => pick("weekday", (d as unknown as { payload: Slice }).payload.key)} className="cursor-pointer">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                    <Cell key={d} fill="var(--series-1)" opacity={filters.weekday && filters.weekday !== String(d) ? 0.35 : 1} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Pouls des réceptions" hint="Vélocité depuis la dernière réception de chaque livre.">
          <DataTable
            data={pulse.slice(0, 15).map((p) => ({ ...p, id: p.bookId }))}
            columns={[
              { header: "Titre", primary: true, accessor: (p) => p.title },
              { header: "Réception", accessor: (p) => `J-${p.days - 1} · ${p.restockQty} / lot` },
              { header: "Écoulé", align: "right", accessor: (p) => `${p.sold} (${p.sellThroughPct} %)` },
              { header: "Ex. / sem.", align: "right", accessor: (p) => p.velocityPerWeek.toLocaleString("fr-FR") },
            ]}
            emptyState={<EmptyState size="sm" title="Aucune réception suivie de ventes" />}
          />
        </Card>
        <Card title="Stock faible" hint="Au seuil ou en dessous, avec l'autonomie estimée sur les ventes des 30 derniers jours.">
          <DataTable
            data={low.slice(0, 30).map((l) => ({ ...l, id: l.bookId }))}
            columns={[
              { header: "Titre", primary: true, accessor: (l) => l.title },
              { header: "Stock", align: "right", accessor: (l) => `${l.stock} / ${l.minStock}` },
              { header: "Ventes 30 j", align: "right", accessor: (l) => l.sold30 },
              { header: "Autonomie", align: "right", accessor: (l) => (l.daysLeft === null ? "—" : `${l.daysLeft} j`) },
            ]}
            emptyState={<EmptyState size="sm" title="Aucun livre au seuil" />}
          />
        </Card>
      </div>
    </div>
  );
}
