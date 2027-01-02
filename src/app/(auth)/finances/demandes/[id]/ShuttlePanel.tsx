"use client";

import { useState } from "react";
import { Alert, Button, Input, Modal, StatusChip, Textarea } from "@/components/ui";
import { SHUTTLE_NATURE_LABELS, isDepositPending, isShuttleNature } from "@/modules/accounting/schemas";

type DateLike = string | Date;

export interface ShuttleInfo {
  status: string;
  amount: number | string;
  shuttleNature?: string | null;
  shuttleVendor?: string | null;
  shuttleLiters?: number | null;
  shuttleKm?: number | null;
  depositReturnedAt?: DateLike | null;
  depositReturnedAmount?: number | string | null;
  depositReturnNote?: string | null;
}

function fmtAmount(n: number | string) {
  return Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

function fmtDay(d: DateLike) {
  return new Date(d).toLocaleDateString("fr-FR", { day: "2-digit", month: "long", year: "numeric" });
}

/**
 * Précisions d'une demande de la Navette et suivi de la caution (décision du 2 janvier 2027) :
 * la compta note la restitution ; tant que ce n'est pas fait, la caution reste « à rendre ».
 */
export default function ShuttlePanel({ request, canManage, disabled, onPatch }: {
  readonly request: ShuttleInfo;
  readonly canManage: boolean;
  readonly disabled: boolean;
  readonly onPatch: (body: Record<string, unknown>) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false);
  const [amount, setAmount] = useState(String(request.amount));
  const [day, setDay] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const nature = request.shuttleNature;
  if (!isShuttleNature(nature)) return null;

  const isDeposit = nature === "DEPOSIT";
  const pending = isDepositPending(request);
  const facts: [string, string][] = [["Nature", SHUTTLE_NATURE_LABELS[nature]]];
  if (request.shuttleVendor) facts.push(["Loueur", request.shuttleVendor]);
  if (request.shuttleLiters) facts.push(["Litres", `${request.shuttleLiters.toLocaleString("fr-FR")} L`]);
  if (request.shuttleKm) facts.push(["Kilomètres", `${request.shuttleKm.toLocaleString("fr-FR")} km`]);

  async function save() {
    const ok = await onPatch({ action: "recordDepositReturn", amount: Number.parseFloat(amount) || 0, returnedAt: day, note: note || undefined });
    if (ok) setOpen(false);
  }

  return (
    <section className="flex flex-col gap-3" aria-labelledby="shuttle-title">
      <h2 id="shuttle-title" className="font-display text-[17px] font-semibold leading-6 text-ink">Navette</h2>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k} className="flex flex-col">
            <dt className="text-[13px] leading-[18px] text-ink-muted">{k}</dt>
            <dd className="text-[15px] leading-[22px] text-ink">{v}</dd>
          </div>
        ))}
      </dl>

      {isDeposit && request.depositReturnedAt && (
        <Alert
          tone="success"
          title={`Caution rendue le ${fmtDay(request.depositReturnedAt)} : ${fmtAmount(request.depositReturnedAmount ?? 0)}.`}
          action={canManage ? (
            <Button variant="ghost" size="sm" disabled={disabled} onClick={() => onPatch({ action: "cancelDepositReturn" })}>
              Annuler
            </Button>
          ) : undefined}
        >
          {request.depositReturnNote}
        </Alert>
      )}

      {pending && (
        <Alert
          tone="warning"
          title="Caution à rendre."
          action={canManage ? (
            <Button variant="secondary" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
              Noter la restitution
            </Button>
          ) : undefined}
        >
          Elle reste dans la file de la comptabilité jusqu&apos;à ce que le loueur la rende.
        </Alert>
      )}

      {isDeposit && !request.depositReturnedAt && !pending && (
        <p className="text-[15px] leading-[22px] text-ink-muted">
          <StatusChip tone="neutral">Caution</StatusChip> Son retour se suivra une fois la demande validée.
        </p>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Noter la restitution de la caution">
        <div className="flex flex-col gap-4">
          <Input
            label="Montant rendu (€)"
            type="number"
            inputMode="decimal"
            min={0}
            max={Number(request.amount)}
            step={0.01}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            hint={`Caution versée : ${fmtAmount(request.amount)}. Moins si le loueur a retenu une part.`}
          />
          <Input label="Rendue le" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
          <Textarea label="Note (facultatif)" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="ex : 50 € retenus pour le lavage" />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setOpen(false)}>Annuler</Button>
            <Button onClick={save} disabled={disabled || !day}>Enregistrer</Button>
          </div>
        </div>
      </Modal>
    </section>
  );
}
