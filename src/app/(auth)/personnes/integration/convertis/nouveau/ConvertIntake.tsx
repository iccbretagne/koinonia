"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Alert, Button, Checkbox, Input, SearchInput, StatusChip } from "@/components/ui";
import RadioGroup from "@/components/ui/RadioGroup";
import { AGE_RANGE_LABELS, AGE_RANGES } from "@/modules/integration/schemas";
import { paths } from "@/lib/paths";
import PhoneInput from "@/components/ui/PhoneInput";
import { isValidPhone } from "@/lib/phone";

interface Match {
  id: string;
  name: string;
  phone: string | null;
  newcomer: boolean;
  hasFollowUp: boolean;
}

export default function ConvertIntake({ churchId }: { readonly churchId: string }) {
  const uid = useId();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [matches, setMatches] = useState<Match[] | null>(null);
  const [form, setForm] = useState({ firstName: "", lastName: "", phone: "", address: "", ageRange: "", consent: false });
  const [duplicates, setDuplicates] = useState<{ id: string; name: string }[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (q.trim().length < 2) return;
    const t = setTimeout(async () => {
      const res = await fetch(`/api/integration/convertis/search?${new URLSearchParams({ churchId, q })}`).catch(() => null);
      if (res?.ok) setMatches(await res.json());
    }, 250);
    return () => clearTimeout(t);
  }, [q, churchId]);

  async function send(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/integration/convertis", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ churchId, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (res.status === 409 && json.duplicates) {
        setDuplicates(json.duplicates);
        return;
      }
      if (!res.ok) throw new Error(json.error ?? "Enregistrement impossible");
      router.push(`${paths.integration.request(json.requestId)}?piste=msdp`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Enregistrement impossible");
    } finally {
      setBusy(false);
    }
  }

  const shown = q.trim().length >= 2 ? matches : null;
  const ready = form.firstName.trim() && form.lastName.trim() && isValidPhone(form.phone) && form.ageRange && form.consent;

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-2 font-display text-[15px] font-semibold text-ink">1. La personne a-t-elle déjà une fiche ?</h2>
        <SearchInput aria-label="Rechercher une fiche" placeholder="Nom, prénom ou téléphone…" value={q} onChange={(e) => setQ(e.target.value)} />
        {shown && (
          <ul className="mt-3 divide-y divide-line">
            {shown.length === 0 && <li className="py-2 text-sm text-ink-muted">Aucune fiche trouvée : saisissez-la ci-dessous.</li>}
            {shown.map((m) => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="min-w-0">
                  <span className="block font-semibold text-ink">{m.name}</span>
                  <span className="text-[13px] text-ink-muted">{m.phone ?? "—"}</span>
                </span>
                {m.hasFollowUp ? (
                  <Link href={`${paths.integration.request(m.id)}?piste=msdp`} className="text-sm font-semibold text-brand-text underline">
                    Déjà suivie — voir la fiche
                  </Link>
                ) : (
                  <Button type="button" size="sm" disabled={busy} onClick={() => send({ existingRequestId: m.id })}>
                    Ouvrir le suivi MSDP
                  </Button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="rounded-card border border-line bg-surface p-4 shadow-card">
        <h2 className="mb-3 font-display text-[15px] font-semibold text-ink">2. Sinon, nouvelle fiche</h2>
        <div className="flex flex-col gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input id={`${uid}-first`} label="Prénom" value={form.firstName} onChange={(e) => setForm((f) => ({ ...f, firstName: e.target.value }))} />
            <Input id={`${uid}-last`} label="Nom" value={form.lastName} onChange={(e) => setForm((f) => ({ ...f, lastName: e.target.value }))} />
          </div>
          <PhoneInput id={`${uid}-phone`} label="Téléphone" value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          <Input id={`${uid}-address`} label="Quartier ou commune (facultatif)" value={form.address} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          <RadioGroup
            legend="Tranche d'âge"
            variant="chips"
            name="ageRange"
            options={AGE_RANGES.map((v) => ({ value: v, label: AGE_RANGE_LABELS[v] }))}
            value={form.ageRange}
            onChange={(v) => setForm((f) => ({ ...f, ageRange: v }))}
          />
          <label className="flex min-h-11 items-start gap-3 text-[15px] text-ink">
            <Checkbox className="mt-0.5" checked={form.consent} onChange={(e) => setForm((f) => ({ ...f, consent: e.target.checked }))} />
            <span>La personne accepte que ces informations servent à son suivi par l&apos;équipe MSDP (24 mois au plus).</span>
          </label>
          {duplicates && (
            <Alert tone="warning">
              Une fiche existe déjà avec ce téléphone :{" "}
              {duplicates.map((d, i) => (
                <span key={d.id}>
                  {i > 0 && ", "}
                  <Link href={paths.integration.request(d.id)} className="font-semibold underline">{d.name}</Link>
                </span>
              ))}
              . Rattachez-la plutôt depuis la recherche, ou créez quand même.
            </Alert>
          )}
          {error && <Alert tone="danger">{error}</Alert>}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={!ready || busy} onClick={() => send({ ...form, confirmDuplicate: Boolean(duplicates) })}>
              {busy ? "Enregistrement…" : duplicates ? "Créer quand même" : "Créer la fiche et le suivi"}
            </Button>
            {!ready && <StatusChip>Prénom, nom, téléphone valide, âge et accord requis</StatusChip>}
          </div>
        </div>
      </section>
    </div>
  );
}
