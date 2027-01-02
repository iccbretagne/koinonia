"use client";

import type { ReactNode } from "react";
import { Checkbox, Menu, type MenuItem } from "@/components/ui";

export interface CompactRow {
  readonly id: string;
  readonly title: string;
  readonly meta?: ReactNode;
  readonly chip?: ReactNode;
  /** Gestes de la ligne, sous « ⋯ » ; le premier sert aussi d'appui sur la ligne. */
  readonly actions: readonly MenuItem[];
}

/**
 * Liste de personnes ou d'objets, interface 2.0 (spec 108) : une ligne par élément, appui pour le
 * geste principal, « ⋯ » pour les autres, cases à cocher seulement en mode sélection.
 */
export default function CompactRows({
  rows,
  selectedIds,
  onToggle,
  selecting = false,
  className = "",
}: {
  readonly rows: readonly CompactRow[];
  readonly selectedIds?: ReadonlySet<string>;
  readonly onToggle?: (id: string) => void;
  readonly selecting?: boolean;
  readonly className?: string;
}) {
  return (
    <ul className={`overflow-hidden rounded-card border border-line bg-surface ${className}`}>
      {rows.map((r) => {
        const main = r.actions[0];
        const body = (
          <span className="min-w-0 flex-1">
            <span className="block text-base font-semibold leading-[22px] text-ink">{r.title}</span>
            {r.meta && <span className="block text-[13px] leading-[18px] text-ink-muted">{r.meta}</span>}
          </span>
        );
        const classes = "flex min-h-15 min-w-0 flex-1 items-center gap-3 py-2.5 pl-4 text-left";
        const selected = selectedIds?.has(r.id) ?? false;
        let content: ReactNode;
        if (selecting) {
          content = (
            <label className={`${classes} cursor-pointer pr-4`}>
              <Checkbox checked={selected} onChange={() => onToggle?.(r.id)} aria-label={`Sélectionner ${r.title}`} />
              {body}
              {r.chip}
            </label>
          );
        } else if (main?.onSelect) {
          content = (
            <button
              type="button"
              onClick={main.onSelect}
              className={`${classes} cursor-pointer hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus`}
            >
              {body}
              {r.chip}
            </button>
          );
        } else {
          content = (
            <div className={`${classes} pr-4`}>
              {body}
              {r.chip}
            </div>
          );
        }
        return (
          <li key={r.id} data-row-id={r.id} className={`flex items-center border-t border-line first:border-t-0 ${selected ? "bg-brand-soft" : ""}`}>
            {content}
            {!selecting && r.actions.length > 0 && <Menu label={`Actions pour ${r.title}`} items={r.actions} className="mr-1" />}
          </li>
        );
      })}
    </ul>
  );
}
