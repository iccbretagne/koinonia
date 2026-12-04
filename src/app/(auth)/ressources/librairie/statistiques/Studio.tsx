"use client";

import { useMemo, useState } from "react";
import { ArrowLeftRight, Download } from "lucide-react";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import FilterChip from "@/components/ui/FilterChip";
import Select from "@/components/ui/Select";
import { DIMENSIONS, formatMetric, matrix, matrixCsv, METRICS, STUDIO_DIMS, STUDIO_PRESETS, type Context, type Dim, type Metric, type Row } from "./_dashboard";

/**
 * « Data Studio » d'eLib : matrice croisée de deux dimensions pour une mesure, sur les ventes
 * filtrées par la vue d'ensemble. Intensité de la cellule = une seule teinte (séquentiel) ; la
 * valeur reste écrite en encre du texte. Export CSV.
 */
export default function Studio({ ctx, rows, period }: { readonly ctx: Context; readonly rows: Row[]; readonly period: { from: string; to: string } }) {
  const [rowDim, setRowDim] = useState<Dim>("moment");
  const [colDim, setColDim] = useState<Dim>("age");
  const [metric, setMetric] = useState<Metric>("revenue");
  const m = useMemo(() => matrix(rows, rowDim, colDim, metric, ctx), [rows, rowDim, colDim, metric, ctx]);
  const dimOptions = STUDIO_DIMS.map((d) => ({ value: d, label: DIMENSIONS[d] }));

  const download = () => {
    const blob = new Blob([matrixCsv(m, rowDim, colDim, metric)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `librairie-${rowDim}-${colDim}-${period.from}-${period.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  // Mesures additives : la part de la cellule sur le maximum guide l'intensité ; jamais au-delà de
  // 55 % de la teinte, pour que l'encre du texte reste lisible en clair comme en sombre.
  const shade = (v: number) => (m.max > 0 && v > 0 ? `color-mix(in oklab, var(--series-1) ${Math.round((v / m.max) * 55)}%, transparent)` : undefined);

  return (
    <div className="flex flex-col gap-4">
      <div role="group" aria-label="Croisements prêts à l'emploi" className="flex flex-wrap gap-2">
        {STUDIO_PRESETS.map((p) => (
          <FilterChip
            key={p.label}
            pressed={rowDim === p.rows && colDim === p.cols && metric === p.metric}
            onClick={() => {
              setRowDim(p.rows);
              setColDim(p.cols);
              setMetric(p.metric);
            }}
          >
            {p.label}
          </FilterChip>
        ))}
      </div>
      <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[1fr_auto_1fr_1fr_auto]">
        <Select label="Lignes" value={rowDim} onChange={(e) => setRowDim(e.target.value as Dim)} options={dimOptions} />
        <Button
          variant="ghost"
          aria-label="Inverser lignes et colonnes"
          onClick={() => {
            setRowDim(colDim);
            setColDim(rowDim);
          }}
        >
          <ArrowLeftRight aria-hidden="true" className="size-4" />
        </Button>
        <Select label="Colonnes" value={colDim} onChange={(e) => setColDim(e.target.value as Dim)} options={dimOptions} />
        <Select label="Mesure" value={metric} onChange={(e) => setMetric(e.target.value as Metric)} options={(Object.keys(METRICS) as Metric[]).map((k) => ({ value: k, label: METRICS[k] }))} />
        <Button variant="secondary" onClick={download} disabled={!rows.length}>
          <Download aria-hidden="true" className="size-4" /> CSV
        </Button>
      </div>

      {rows.length === 0 ? (
        <EmptyState size="sm" title="Aucune vente sur la période" />
      ) : rowDim === colDim ? (
        <EmptyState size="sm" title="Choisissez deux dimensions différentes" />
      ) : (
        <div className="overflow-x-auto rounded-card border border-line bg-surface">
          <table className="w-full border-collapse text-sm">
            <caption className="sr-only">
              {METRICS[metric]} par {DIMENSIONS[rowDim]} et {DIMENSIONS[colDim]}
            </caption>
            <thead>
              <tr className="border-b border-line">
                <th scope="col" className="sticky left-0 bg-surface px-3 py-2 text-left font-semibold text-ink-muted">
                  {DIMENSIONS[rowDim]} \ {DIMENSIONS[colDim]}
                </th>
                {m.cols.map((c) => (
                  <th key={c.key} scope="col" className="px-3 py-2 text-right font-semibold whitespace-nowrap text-ink">
                    {c.label}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right font-semibold text-ink">
                  Total
                </th>
              </tr>
            </thead>
            <tbody>
              {m.rows.map((r, i) => (
                <tr key={r.key} className="border-b border-line last:border-b-0">
                  <th scope="row" className="sticky left-0 max-w-56 truncate bg-surface px-3 py-2 text-left font-medium text-ink">
                    {r.label}
                  </th>
                  {m.cells[i].map((v, j) => (
                    <td key={m.cols[j].key} className="px-3 py-2 text-right tabular-nums whitespace-nowrap text-ink" style={{ background: shade(v) }}>
                      {v ? formatMetric(v, metric) : <span className="text-ink-subtle">—</span>}
                    </td>
                  ))}
                  <td className="bg-surface-sunken px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-ink">{formatMetric(m.rowTotals[i], metric)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line bg-surface-sunken">
                <th scope="row" className="sticky left-0 bg-surface-sunken px-3 py-2 text-left font-semibold text-ink">
                  Total
                </th>
                {m.colTotals.map((v, j) => (
                  <td key={m.cols[j].key} className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-ink">
                    {formatMetric(v, metric)}
                  </td>
                ))}
                <td className="px-3 py-2 text-right font-semibold tabular-nums whitespace-nowrap text-ink">{formatMetric(m.total, metric)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-sm text-ink-muted">Les filtres de la vue d&apos;ensemble s&apos;appliquent aussi à la matrice. Un avoir est rangé avec la vente qu&apos;il corrige.</p>
    </div>
  );
}
