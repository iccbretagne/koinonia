"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Copy, KeyRound, Landmark } from "lucide-react";
import { Alert, Button, CheckboxGroup, ConfirmModal, Input, Modal, RadioGroup, Select, StatusChip, useToast } from "@/components/ui";
import type { DelegationView } from "@/modules/finance-delegation";
import { PRESETS, matchingPreset, normalizeCapabilities, presetKeys, type CapabilityView, type PresetKey } from "@/modules/finance-delegation/schemas";

interface Person {
  userId: string;
  name: string;
  accountant: boolean;
}
interface People {
  allAccountants: boolean;
  memberIds: string[];
}
type Dialog =
  | { kind: "give" }
  | { kind: "rights"; delegation: DelegationView }
  | { kind: "accept" }
  | { kind: "people"; delegation: DelegationView }
  | { kind: "direct" };

const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
const day = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Paris" });

async function call<T>(url: string, method: string, json?: unknown): Promise<T> {
  const res = await fetch(url, {
    method,
    ...(json === undefined ? {} : { body: JSON.stringify(json), headers: { "Content-Type": "application/json" } }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(body.details) ? body.details.map((d: { message: string }) => d.message).join(" ") : null;
    throw new Error(detail ?? body.error ?? "L'action n'a pas abouti. Réessayez.");
  }
  return body as T;
}
const errorText = (e: unknown) => (e instanceof Error ? e.message : "L'action n'a pas abouti. Réessayez.");

/** Droits confiés : trois préréglages, ou à la carte. */
function RightsFields({ capabilities, value, onChange }: { readonly capabilities: readonly CapabilityView[]; readonly value: string[]; readonly onChange: (v: string[]) => void }) {
  const preset = matchingPreset(value, capabilities);
  const [custom, setCustom] = useState(preset === null);
  return (
    <div className="flex flex-col gap-4">
      <RadioGroup<PresetKey | "custom">
        legend="Ce que vous confiez"
        variant="cards"
        value={custom ? "custom" : (preset ?? "custom")}
        onChange={(v) => {
          setCustom(v === "custom");
          if (v !== "custom") onChange(presetKeys(v, capabilities));
        }}
        options={[
          ...PRESETS.map((p) => ({ value: p.key, label: p.label, description: p.description })),
          { value: "custom" as const, label: "À la carte", description: "Choisir droit par droit." },
        ]}
      />
      {custom && (
        <CheckboxGroup
          label="Droits"
          selected={value}
          onChange={(next) => {
            // Retirer « Consulter » retire aussi ce qui le suppose.
            const removed = value.filter((k) => !next.includes(k));
            const kept = next.filter((k) => !capabilities.find((c) => c.key === k)?.implies?.some((i) => removed.includes(i)));
            onChange(normalizeCapabilities(kept, capabilities));
          }}
          options={capabilities.map((c) => ({
            value: c.key,
            label: (
              <>
                <span className="font-semibold">{c.group} : {c.label.toLowerCase()}</span>
                <span className="block text-[13px] leading-[18px] text-ink-muted">{c.description}</span>
              </>
            ),
          }))}
        />
      )}
      <p className="text-[13px] leading-[18px] text-ink-muted">
        Ne se confient jamais : rouvrir un mois clôturé, la page de dons et l&apos;IBAN, la trésorerie de la librairie, les rôles.
      </p>
    </div>
  );
}

/** Personnes qui pilotent : toute l'équipe compta, et des personnes nommées. */
function PeopleFields({ people, value, onChange }: { readonly people: readonly Person[]; readonly value: People; readonly onChange: (v: People) => void }) {
  const accountants = people.filter((p) => p.accountant).length;
  return (
    <div className="flex flex-col gap-4">
      <RadioGroup<"named" | "team">
        legend="Qui tiendra ces comptes"
        variant="cards"
        value={value.allAccountants ? "team" : "named"}
        onChange={(v) => onChange({ ...value, allAccountants: v === "team" })}
        options={[
          { value: "named", label: "Des personnes nommées", description: "Seules les personnes cochées, même si l'équipe change." },
          {
            value: "team",
            label: "Toute l'équipe compta",
            description: `Tous les comptes de rôle Comptable, présents et à venir (${accountants} aujourd'hui).`,
          },
        ]}
      />
      <CheckboxGroup
        label={value.allAccountants ? "En plus de l'équipe compta" : "Personnes"}
        selected={value.memberIds}
        onChange={(memberIds) => onChange({ ...value, memberIds })}
        options={people
          .filter((p) => !value.allAccountants || !p.accountant || value.memberIds.includes(p.userId))
          .map((p) => ({ value: p.userId, label: `${p.name} (${p.accountant ? "Comptable" : "Admin"})` }))}
      />
    </div>
  );
}

function rightsText(keys: readonly string[], capabilities: readonly CapabilityView[]) {
  const preset = matchingPreset(keys, capabilities);
  if (preset) return PRESETS.find((p) => p.key === preset)!.label;
  return capabilities.filter((c) => keys.includes(c.key)).map((c) => `${c.group} : ${c.label.toLowerCase()}`).join(" · ");
}

function peopleText(d: DelegationView) {
  const names = d.members.map((m) => m.name);
  return [...(d.allAccountants ? ["toute l'équipe compta"] : []), ...names].join(", ") || "personne";
}

/**
 * Pilotage financier (spec 106) dans les paramètres de l'église : confier ses comptes à une autre
 * église, et tenir ceux d'églises qui vous les ont confiés. Le Super Admin peut aussi tout mettre
 * en place directement.
 */
export default function FinanceDelegationCard({
  churchId,
  churchName,
  capabilities,
  given,
  received,
  people,
  otherChurches,
}: {
  readonly churchId: string;
  readonly churchName: string;
  readonly capabilities: readonly CapabilityView[];
  readonly given: DelegationView | null;
  readonly received: readonly DelegationView[];
  readonly people: readonly Person[];
  /** Églises proposées au Super Admin pour une mise en place directe ; `null` pour un Admin. */
  readonly otherChurches: readonly { id: string; name: string }[] | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [revoking, setRevoking] = useState<DelegationView | null>(null);
  const [rights, setRights] = useState<string[]>([]);
  const [chosen, setChosen] = useState<People>({ allAccountants: false, memberIds: [] });
  const [code, setCode] = useState("");
  const [preview, setPreview] = useState<{ owner: string; capabilities: string[] } | null>(null);
  const [created, setCreated] = useState<{ code: string; expiresAt: string } | null>(null);
  const [delegateId, setDelegateId] = useState("");
  const [candidates, setCandidates] = useState<Person[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function open(next: Dialog) {
    setError(null);
    setPreview(null);
    setCode("");
    setCreated(null);
    setDelegateId("");
    setCandidates([]);
    setRights(next.kind === "rights" ? next.delegation.capabilities : presetKeys("full", capabilities));
    setChosen(
      next.kind === "people"
        ? { allAccountants: next.delegation.allAccountants, memberIds: next.delegation.members.map((m) => m.userId) }
        : { allAccountants: false, memberIds: [] }
    );
    setDialog(next);
  }

  function close() {
    setDialog(null);
    router.refresh();
  }

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }

  const createCode = () =>
    run(async () => {
      setCreated(await call<{ code: string; expiresAt: string }>("/api/finance-delegations", "POST", { churchId, capabilities: rights }));
    });
  const readCode = () =>
    run(async () => {
      setPreview(await call("/api/finance-delegations/preview", "POST", { churchId, code }));
    });
  const accept = () =>
    run(async () => {
      await call("/api/finance-delegations/accept", "POST", { churchId, code, ...chosen });
      toast.success(`Vous tenez désormais les comptes de ${preview?.owner}`);
      close();
    });
  const saveRights = (id: string) =>
    run(async () => {
      await call(`/api/finance-delegations/${id}`, "PATCH", { capabilities: rights });
      toast.success("Droits enregistrés");
      close();
    });
  const savePeople = (id: string) =>
    run(async () => {
      await call(`/api/finance-delegations/${id}`, "PATCH", { people: chosen });
      toast.success("Personnes enregistrées");
      close();
    });
  const createDirect = () =>
    run(async () => {
      await call("/api/finance-delegations/direct", "POST", { ownerChurchId: churchId, delegateChurchId: delegateId, capabilities: rights, ...chosen });
      toast.success("Pilotage en place : les Admins des deux églises sont prévenus");
      close();
    });
  const chooseDelegate = (id: string) => {
    setDelegateId(id);
    setChosen({ allAccountants: false, memberIds: [] });
    setCandidates([]);
    if (id) void run(async () => setCandidates(await call<Person[]>(`/api/finance-delegations/candidates?churchId=${id}`, "GET")));
  };

  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    try {
      await call(`/api/finance-delegations/${revoking.id}`, "DELETE");
      toast.success(revoking.status === "PENDING" ? "Code annulé" : "Pilotage terminé");
      router.refresh();
    } catch (e) {
      toast.error(errorText(e));
    } finally {
      setBusy(false);
      setRevoking(null);
    }
  }

  const nobody = !chosen.allAccountants && chosen.memberIds.length === 0;
  const footer = (confirm: string, pending: string, onConfirm: () => void, disabled = false) => (
    <div className="flex flex-wrap justify-end gap-2">
      <Button variant="ghost" onClick={() => setDialog(null)}>Annuler</Button>
      <Button disabled={busy || disabled} onClick={onConfirm}>{busy ? pending : confirm}</Button>
    </div>
  );

  return (
    <section className="flex flex-col gap-4" aria-labelledby="pilotage-financier">
      <div className="flex flex-col gap-1">
        <h2 id="pilotage-financier" className="font-display text-[17px] font-semibold leading-6 text-ink">Pilotage financier</h2>
        <p className="text-[15px] leading-[22px] text-ink-muted">
          Une église peut confier ses comptes à la compta d&apos;une autre, sans y créer de rôle. Chacune garde sa comptabilité, et peut y mettre fin à tout moment.
        </p>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <KeyRound aria-hidden="true" className="size-5 text-ink-muted" strokeWidth={1.75} />
          <h3 className="min-w-0 flex-1 text-[15px] font-semibold leading-[22px] text-ink">Les comptes de {churchName}</h3>
          {!given && <StatusChip tone="neutral">Tenus sur place</StatusChip>}
          {given?.status === "PENDING" && <StatusChip tone="warning">Code en attente</StatusChip>}
          {given?.status === "ACTIVE" && <StatusChip tone="success">Confiés</StatusChip>}
        </div>
        {!given && <p className="text-[15px] leading-[22px] text-ink-muted">Aucune autre église n&apos;y a accès.</p>}
        {given?.status === "PENDING" && (
          <p className="text-[15px] leading-[22px] text-ink">
            {rightsText(given.capabilities, capabilities)}. Le code expire le {given.codeExpiresAt && dateTime.format(new Date(given.codeExpiresAt))} ; il n&apos;est montré qu&apos;à sa création.
          </p>
        )}
        {given?.status === "ACTIVE" && (
          <dl className="grid gap-x-4 gap-y-1 text-[15px] leading-[22px] sm:grid-cols-[auto_1fr]">
            <dt className="text-ink-muted">Confiés à</dt>
            <dd className="text-ink">{given.delegate?.name}{given.activatedAt && `, depuis le ${day.format(new Date(given.activatedAt))}`}</dd>
            <dt className="text-ink-muted">Droits</dt>
            <dd className="text-ink">{rightsText(given.capabilities, capabilities)}</dd>
            <dt className="text-ink-muted">Tenus par</dt>
            <dd className="text-ink">{peopleText(given)}</dd>
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          {given?.status !== "ACTIVE" && (
            <Button variant="secondary" onClick={() => open({ kind: "give" })}>
              {given ? "Créer un nouveau code" : "Confier les comptes"}
            </Button>
          )}
          {given?.status !== "ACTIVE" && otherChurches && otherChurches.length > 0 && (
            <Button variant="secondary" onClick={() => open({ kind: "direct" })}>Mettre en place directement</Button>
          )}
          {given?.status === "ACTIVE" && <Button variant="secondary" onClick={() => open({ kind: "rights", delegation: given })}>Changer les droits</Button>}
          {given && <Button variant="ghost" onClick={() => setRevoking(given)}>{given.status === "PENDING" ? "Annuler le code" : "Reprendre les comptes"}</Button>}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4">
        <div className="flex flex-wrap items-center gap-2">
          <Landmark aria-hidden="true" className="size-5 text-ink-muted" strokeWidth={1.75} />
          <h3 className="min-w-0 flex-1 text-[15px] font-semibold leading-[22px] text-ink">Les comptes que {churchName} tient pour d&apos;autres</h3>
        </div>
        {received.length === 0 ? (
          <p className="text-[15px] leading-[22px] text-ink-muted">Aucune église ne vous a confié ses comptes.</p>
        ) : (
          <ul className="divide-y divide-line">
            {received.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-[15px] font-semibold leading-[22px] text-ink">{d.owner.name}</p>
                  <p className="text-[13px] leading-[18px] text-ink-muted">{rightsText(d.capabilities, capabilities)} · tenus par {peopleText(d)}</p>
                </div>
                <Button variant="secondary" size="sm" aria-label={`Choisir les personnes pour ${d.owner.name}`} onClick={() => open({ kind: "people", delegation: d })}>
                  Choisir les personnes
                </Button>
                <Button variant="ghost" size="sm" aria-label={`Rendre les comptes de ${d.owner.name}`} onClick={() => setRevoking(d)}>
                  Rendre les comptes
                </Button>
              </li>
            ))}
          </ul>
        )}
        <div>
          <Button variant="secondary" onClick={() => open({ kind: "accept" })}>Saisir un code reçu</Button>
        </div>
      </div>

      {dialog?.kind === "give" && (
        <Modal open onClose={close} title={created ? "Code à transmettre" : "Confier les comptes"}>
          <div className="flex flex-col gap-4">
            {created ? (
              <>
                <p className="text-[15px] leading-[22px] text-ink">
                  Donnez ce code à l&apos;Admin de l&apos;église qui tiendra vos comptes. Il sert une seule fois, jusqu&apos;au {dateTime.format(new Date(created.expiresAt))}.
                </p>
                <p className="select-all rounded-control bg-surface-sunken px-4 py-3 text-center font-mono text-xl font-semibold tracking-wider text-ink">{created.code}</p>
                <Alert tone="warning">Il ne sera plus affiché après fermeture. Ne le postez pas dans un groupe.</Alert>
                <div className="flex flex-wrap justify-end gap-2">
                  <Button
                    variant="secondary"
                    onClick={() => void navigator.clipboard.writeText(created.code).then(() => toast.success("Code copié"), () => toast.error("Copie impossible : recopiez le code."))}
                  >
                    <Copy aria-hidden="true" className="size-4" strokeWidth={1.75} /> Copier
                  </Button>
                  <Button onClick={close}>Terminé</Button>
                </div>
              </>
            ) : (
              <>
                <RightsFields capabilities={capabilities} value={rights} onChange={setRights} />
                {error && <Alert tone="danger">{error}</Alert>}
                {footer("Créer le code", "Création…", () => void createCode(), rights.length === 0)}
              </>
            )}
          </div>
        </Modal>
      )}

      {dialog?.kind === "rights" && (
        <Modal open onClose={() => setDialog(null)} title="Changer les droits">
          <div className="flex flex-col gap-4">
            <RightsFields capabilities={capabilities} value={rights} onChange={setRights} />
            {error && <Alert tone="danger">{error}</Alert>}
            {footer("Enregistrer les droits", "Enregistrement…", () => void saveRights(dialog.delegation.id), rights.length === 0)}
          </div>
        </Modal>
      )}

      {dialog?.kind === "accept" && (
        <Modal open onClose={() => setDialog(null)} title="Tenir les comptes d'une autre église">
          <div className="flex flex-col gap-4">
            {preview ? (
              <>
                <Alert tone="info" title={`${preview.owner} vous confie ses comptes.`}>{rightsText(preview.capabilities, capabilities)}.</Alert>
                <PeopleFields people={people} value={chosen} onChange={setChosen} />
                {error && <Alert tone="danger">{error}</Alert>}
                {footer("Accepter", "Mise en place…", () => void accept(), nobody)}
              </>
            ) : (
              <form
                className="flex flex-col gap-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void readCode();
                }}
              >
                <Input label="Code reçu" required autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="XXXX-XXXX-XXXX" value={code} onChange={(e) => setCode(e.target.value)} hint="Vous verrez ce qui vous est confié avant d'accepter." />
                {error && <Alert tone="danger">{error}</Alert>}
                <div className="flex flex-wrap justify-end gap-2">
                  <Button variant="ghost" onClick={() => setDialog(null)}>Annuler</Button>
                  <Button type="submit" disabled={busy || code.trim().length === 0}>{busy ? "Lecture…" : "Lire le code"}</Button>
                </div>
              </form>
            )}
          </div>
        </Modal>
      )}

      {dialog?.kind === "people" && (
        <Modal open onClose={() => setDialog(null)} title={`Comptes de ${dialog.delegation.owner.name}`}>
          <div className="flex flex-col gap-4">
            <PeopleFields people={people} value={chosen} onChange={setChosen} />
            {error && <Alert tone="danger">{error}</Alert>}
            {footer("Enregistrer les personnes", "Enregistrement…", () => void savePeople(dialog.delegation.id), nobody)}
          </div>
        </Modal>
      )}

      {dialog?.kind === "direct" && otherChurches && (
        <Modal open onClose={() => setDialog(null)} title={`Confier les comptes de ${churchName}`}>
          <div className="flex flex-col gap-4">
            <p className="text-[15px] leading-[22px] text-ink-muted">Super Admin : sans code, avec effet immédiat. Tous les Admins des deux églises sont prévenus.</p>
            <Select
              label="Église qui tiendra les comptes"
              required
              value={delegateId}
              onChange={(e) => chooseDelegate(e.target.value)}
              options={[{ value: "", label: "Choisir une église" }, ...otherChurches.map((c) => ({ value: c.id, label: c.name }))]}
            />
            <RightsFields capabilities={capabilities} value={rights} onChange={setRights} />
            {delegateId && <PeopleFields people={candidates} value={chosen} onChange={setChosen} />}
            {error && <Alert tone="danger">{error}</Alert>}
            {footer("Mettre en place", "Mise en place…", () => void createDirect(), !delegateId || nobody || rights.length === 0)}
          </div>
        </Modal>
      )}

      <ConfirmModal
        open={revoking !== null}
        title={revoking?.status === "PENDING" ? "Annuler le code ?" : `Mettre fin au pilotage des comptes de ${revoking?.owner.name ?? ""} ?`}
        message={
          revoking?.status === "PENDING"
            ? "Le code ne pourra plus être accepté."
            : `${revoking?.delegate?.name ?? "L'autre église"} perd l'accès immédiatement. Tout ce qui a été saisi reste dans ${revoking?.owner.name ?? "l'église"}.`
        }
        confirmLabel={revoking?.status === "PENDING" ? "Annuler le code" : "Mettre fin"}
        confirmingLabel="En cours…"
        variant="danger"
        confirming={busy}
        onConfirm={() => void revoke()}
        onCancel={() => setRevoking(null)}
      />
    </section>
  );
}
