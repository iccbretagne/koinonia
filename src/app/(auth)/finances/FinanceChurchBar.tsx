"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Landmark } from "lucide-react";
import { Select, useToast } from "@/components/ui";
import { onFinanceChurchChange, setDisplayedFinanceChurch, switchFinanceChurch } from "@/lib/finance-church-client";
import { paths } from "@/lib/paths";

interface Option {
  id: string;
  name: string;
  /** Écrans ouverts par la délégation ; `null` pour sa propre église (tous). */
  hrefs: string[] | null;
}

/** Comptes affichés par l'espace Finances (spec 107) : toujours nommés, changés en un geste. */
export default function FinanceChurchBar({
  selected,
  steering,
  churches,
}: {
  readonly selected: string;
  readonly steering: boolean;
  readonly churches: readonly Option[];
}) {
  const pathname = usePathname();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const name = churches.find((c) => c.id === selected)?.name ?? "";

  useEffect(() => {
    setDisplayedFinanceChurch(selected);
    // Un autre onglet a changé de comptes : celui-ci se recharge plutôt que d'afficher les anciens.
    const stop = onFinanceChurchChange((churchId) => {
      if (churchId !== selected) window.location.assign(paths.finances());
    });
    return () => {
      stop();
      setDisplayedFinanceChurch(null);
    };
  }, [selected]);

  async function choose(id: string) {
    const target = churches.find((c) => c.id === id);
    if (!target || id === selected) return;
    setBusy(true);
    try {
      await switchFinanceChurch(id);
      const stays = pathname === paths.accounting.regional() || !target.hrefs || target.hrefs.includes(pathname);
      const isList = pathname.split("/").length <= 3;
      // Rechargement complet : aucune donnée de l'église précédente ne reste à l'écran.
      window.location.assign(stays && isList ? pathname : (target.hrefs?.[0] ?? paths.finances()));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Changement impossible. Réessayez.");
      setBusy(false);
    }
  }

  return (
    <section
      aria-label="Comptes affichés"
      className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-card border px-4 py-3 print:border-0 print:px-0 ${
        steering ? "border-brand bg-brand-soft" : "border-line bg-surface"
      }`}
    >
      <Landmark aria-hidden="true" className={`size-5 shrink-0 ${steering ? "text-brand-text" : "text-ink-muted"}`} strokeWidth={1.75} />
      <p className="min-w-0 flex-1 basis-52 text-[15px] leading-[22px] text-ink">
        {steering ? "Vous tenez les comptes de " : "Comptes de votre église : "}
        <strong className="font-semibold">{name}</strong>
      </p>
      <div className="w-full sm:w-64 print:hidden">
        <Select
          label="Changer de comptes"
          value={selected}
          disabled={busy}
          onChange={(e) => void choose(e.target.value)}
          options={churches.map((c) => ({ value: c.id, label: c.name }))}
        />
      </div>
    </section>
  );
}
