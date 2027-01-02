"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronsUpDown } from "lucide-react";
import BottomSheet from "@/components/ui/BottomSheet";
import SearchInput from "@/components/ui/SearchInput";
import { paths } from "@/lib/paths";

export interface SwitcherTeam {
  readonly id: string;
  readonly name: string;
  readonly ministryName?: string;
}

/** Au-delà, les pastilles débordent d'un téléphone : une feuille avec recherche prend le relais. */
const MAX_CHIPS = 5;

const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const chip = (active: boolean) =>
  `inline-flex min-h-11 items-center rounded-full border px-4 font-display text-sm font-semibold transition-colors duration-120
   focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${
     active ? "border-transparent bg-brand text-on-brand" : "border-control-line bg-surface text-ink hover:bg-surface-sunken"
   }`;

/**
 * « Moi | Protocole | Pôle ado » : passer de son planning à celui de ses équipes en un appui, au
 * même endroit sur les deux écrans. Indispensable à qui sert **et** tient plusieurs équipes.
 */
export default function TeamSwitcher({ teams, currentId, showMe }: { readonly teams: readonly SwitcherTeam[]; readonly currentId: string | null; readonly showMe: boolean }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  if (teams.length === 0 || (teams.length === 1 && !showMe)) return null;

  const me = showMe && (
    <Link href={paths.planning()} aria-current={currentId === null ? "page" : undefined} className={chip(currentId === null)}>
      Moi
    </Link>
  );

  if (teams.length <= MAX_CHIPS) {
    return (
      <nav aria-label="Choisir un planning" className="flex flex-wrap gap-2">
        {me}
        {teams.map((t) => (
          <Link key={t.id} href={paths.dashboard({ dept: t.id })} aria-current={t.id === currentId ? "page" : undefined} className={chip(t.id === currentId)}>
            {t.name}
          </Link>
        ))}
      </nav>
    );
  }

  const needle = fold(q.trim());
  const shown = teams.filter((t) => fold(`${t.name} ${t.ministryName ?? ""}`).includes(needle));
  return (
    <nav aria-label="Choisir un planning" className="flex flex-wrap gap-2">
      {me}
      <button type="button" aria-haspopup="dialog" onClick={() => setOpen(true)} className={`${chip(currentId !== null)} cursor-pointer gap-2`}>
        {teams.find((t) => t.id === currentId)?.name ?? "Une équipe"}
        <ChevronsUpDown aria-hidden="true" className="size-4" strokeWidth={2} />
      </button>
      <BottomSheet open={open} onClose={() => setOpen(false)} title="Choisir une équipe">
        <SearchInput aria-label="Chercher une équipe" placeholder="Chercher une équipe" value={q} onChange={(e) => setQ(e.target.value)} />
        <ul className="mt-3 overflow-hidden rounded-card border border-line">
          {shown.map((t) => (
            <li key={t.id} className="border-t border-line first:border-t-0">
              <Link
                href={paths.dashboard({ dept: t.id })}
                onClick={() => setOpen(false)}
                aria-current={t.id === currentId ? "page" : undefined}
                className="flex min-h-14 flex-col justify-center px-4 py-2 hover:bg-surface-sunken aria-[current]:bg-brand-soft focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus"
              >
                <span className="text-base font-semibold leading-[22px] text-ink">{t.name}</span>
                {t.ministryName && <span className="text-[13px] leading-[18px] text-ink-muted">{t.ministryName}</span>}
              </Link>
            </li>
          ))}
          {shown.length === 0 && <li className="px-4 py-4 text-[15px] text-ink-muted">Aucune équipe à ce nom.</li>}
        </ul>
      </BottomSheet>
    </nav>
  );
}
