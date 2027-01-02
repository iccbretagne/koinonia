"use client";

import { useState } from "react";
import { Button, StatusChip, useToast } from "@/components/ui";
import { switchFinanceChurch } from "@/lib/finance-church-client";
import { paths } from "@/lib/paths";
import type { RegionalRow } from "./load";

const euro = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

function Figure({ label, value, detail, tone = "text-ink" }: { readonly label: string; readonly value: string; readonly detail?: string; readonly tone?: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[13px] leading-[18px] text-ink-muted">{label}</dt>
      <dd className={`mt-0.5 text-lg font-semibold tabular-nums ${tone}`}>{value}</dd>
      {detail && <dd className="text-[13px] leading-[18px] text-ink-muted">{detail}</dd>}
    </div>
  );
}

function figuresOf(row: RegionalRow) {
  const { requests, treasury, shuttle } = row;
  return [
    ...(treasury ? [{ label: "Trésorerie", value: euro(treasury.total), tone: treasury.total < 0 || treasury.negative ? "text-danger" : "text-ink" }] : []),
    ...(requests
      ? [
          { label: "Demandes à traiter", value: String(requests.toValidate), detail: requests.toValidate > 0 ? euro(requests.amount) : undefined },
          { label: "Paiements à remettre", value: String(requests.toPay) },
          { label: "Justificatifs attendus", value: String(requests.toJustify) },
        ]
      : []),
    ...(shuttle ? [{ label: "Navette", value: euro(shuttle.balance), tone: shuttle.balance < 0 ? "text-danger" : "text-ink" }] : []),
  ];
}

/** Une carte par église : ce qui attend, et l'entrée dans ses comptes. */
export default function RegionalList({ rows, selected }: { readonly rows: readonly RegionalRow[]; readonly selected: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);

  async function open(row: RegionalRow) {
    setBusy(row.churchId);
    try {
      if (row.churchId !== selected) await switchFinanceChurch(row.churchId);
      window.location.assign(row.hrefs[0] ?? paths.accounting.requests());
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Changement impossible. Réessayez.");
      setBusy(null);
    }
  }

  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => {
        const figures = figuresOf(row);
        const toClose = row.treasury?.toClose ?? 0;
        return (
          <li key={row.churchId} className="flex flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <h2 className="min-w-0 font-display text-[17px] font-semibold leading-6 text-ink">{row.name}</h2>
              {row.own && <StatusChip tone="neutral">Votre église</StatusChip>}
              {toClose > 0 && <StatusChip tone="warning">{plural(toClose, "mois à clôturer", "mois à clôturer")}</StatusChip>}
              <Button
                variant={row.churchId === selected ? "primary" : "secondary"}
                size="sm"
                className="ml-auto"
                disabled={busy !== null}
                onClick={() => void open(row)}
                aria-label={`Ouvrir les comptes de ${row.name}`}
              >
                {busy === row.churchId ? "Ouverture…" : "Ouvrir les comptes"}
              </Button>
            </div>
            {figures.length === 0 ? (
              <p className="text-[15px] leading-[22px] text-ink-muted">Rien à afficher : la trésorerie n&apos;est pas encore tenue.</p>
            ) : (
              <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                {figures.map((f) => (
                  <Figure key={f.label} {...f} />
                ))}
              </dl>
            )}
          </li>
        );
      })}
    </ul>
  );
}
