"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import {
  Alert,
  Button,
  ConfirmModal,
  EmptyState,
  Select,
  StatusChip,
  Textarea,
  fieldLabelClasses,
  type StatusTone,
} from "@/components/ui";
import AssigneeSelect, { type AssigneeValue } from "./AssigneeSelect";
import { paths } from "@/lib/paths";

const REJECT_REASON_OPTIONS: [string, string][] = [
  ["OUT_OF_SCOPE", "Hors du champ pastoral"],
  ["DUPLICATE", "Doublon"],
  ["WITHDRAWN", "Demande retirée par la personne"],
  ["UNREACHABLE", "Injoignable"],
  ["REDIRECTED", "Orientée vers un autre service"],
  ["OTHER", "Autre"],
];

interface Requester { id: string; name: string | null; displayName: string | null }
interface AppointmentRequestItem {
  id: string;
  firstName: string;
  lastName: string;
  email: string | null;
  phone: string | null;
  status: string;
  subject?: string;
  message?: string | null;
  masked: boolean;
  createdAt: Date | string;
  user: Requester | null;
}

interface Props {
  readonly churchId: string;
  readonly canQualify: boolean;
  /** À qualifier (`careQueueCounts`, `care:qualify` seulement) : rendez-vous en attente, suivis non confiés. */
  readonly counts: { readonly requests: number; readonly followUps: number };
  readonly requests: AppointmentRequestItem[];
}

const REQUEST_STATUS_LABELS: Record<string, string> = {
  PENDING: "En attente",
  VALIDATED: "Confiée",
  SCHEDULED: "Planifiée",
  CLOSED: "Terminée",
  REJECTED: "Refusée",
};

const REQUEST_STATUS_TONES: Record<string, StatusTone> = {
  PENDING: "warning",
  VALIDATED: "info",
  SCHEDULED: "success",
  CLOSED: "neutral",
  REJECTED: "danger",
};

function QualifyForm({ req, churchId, onDone, onCancel }: {
  readonly req: AppointmentRequestItem;
  readonly churchId: string;
  readonly onDone: (id: string) => void;
  readonly onCancel: () => void;
}) {
  const uid = useId();
  const [assignee, setAssignee] = useState<AssigneeValue | null>(null);
  const [note, setNote] = useState("");
  const [rejectMode, setRejectMode] = useState(false);
  const [reasonCode, setReasonCode] = useState("");
  const [comment, setComment] = useState("");
  const [processing, setProcessing] = useState(false);
  const [confirmReject, setConfirmReject] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(body: Record<string, unknown>) {
    setProcessing(true);
    setError(null);
    try {
      const res = await fetch(`/api/care/requests/${req.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Erreur lors de l'enregistrement");
        return;
      }
      onDone(req.id);
    } catch {
      setError("Erreur réseau");
    } finally {
      setProcessing(false);
    }
  }

  function validate() {
    if (!assignee) return;
    void send({ action: "validate", assignee, note: note || undefined });
  }

  function reject() {
    setConfirmReject(false);
    void send({ action: "reject", reasonCode, comment: comment || undefined });
  }

  if (rejectMode) {
    return (
      <div className="flex flex-col gap-3">
        <Select
          label="Motif de refus"
          required
          value={reasonCode}
          onChange={(e) => setReasonCode(e.target.value)}
          placeholder="Choisir un motif…"
          options={REJECT_REASON_OPTIONS.map(([value, label]) => ({ value, label }))}
          hint={reasonCode ? undefined : "Choisissez un motif pour refuser la demande."}
        />
        <Textarea
          label="Commentaire (facultatif)"
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows={2}
        />
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button size="sm" variant="secondary" onClick={() => setRejectMode(false)} disabled={processing}>
            Annuler
          </Button>
          <Button size="sm" onClick={() => setConfirmReject(true)} disabled={processing || !reasonCode}>
            {processing ? "Refus en cours…" : "Refuser la demande"}
          </Button>
        </div>
        <ConfirmModal
          open={confirmReject}
          title="Refuser cette demande ?"
          message="Le refus est définitif : la demande ne pourra plus être confiée."
          confirmLabel="Refuser la demande"
          confirmingLabel="Refus en cours…"
          variant="primary"
          confirming={processing}
          onConfirm={reject}
          onCancel={() => setConfirmReject(false)}
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor={`${uid}-assignee`} className={`${fieldLabelClasses} mb-1.5 block`}>
          Référent
        </label>
        <AssigneeSelect id={`${uid}-assignee`} churchId={churchId} value={assignee} onChange={setAssignee} />
        {!assignee && <p className="mt-1.5 text-[13px] text-ink-muted">Choisissez un référent pour confier la demande.</p>}
      </div>
      <Textarea
        label="Note transmise au référent (facultatif)"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        rows={2}
      />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:flex-wrap sm:justify-end">
        <Button size="sm" variant="ghost" onClick={onCancel} disabled={processing}>
          Annuler
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setRejectMode(true)} disabled={processing}>
          Refuser la demande
        </Button>
        <Button size="sm" onClick={validate} disabled={processing || !assignee}>
          {processing ? "Envoi en cours…" : "Confier la demande"}
        </Button>
      </div>
    </div>
  );
}

const rowLinkClasses =
  "flex min-h-11 items-center justify-between gap-3 rounded-card border border-line bg-surface px-4 py-3 shadow-card transition-colors " +
  "hover:bg-surface-sunken focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

function RequestsTab({ requests: initial, churchId }: { readonly requests: AppointmentRequestItem[]; readonly churchId: string }) {
  const [requests, setRequests] = useState(initial);
  const [expanded, setExpanded] = useState<string | null>(null);

  const pending = requests.filter((r) => r.status === "PENDING");
  const others = requests.filter((r) => r.status !== "PENDING");

  return (
    <div className="flex flex-col gap-6">
      {pending.length === 0 ? (
        <div className="rounded-card border border-line bg-surface">
          <EmptyState size="sm" title="Aucune demande en attente de qualification" />
        </div>
      ) : (
        <ul className="flex flex-col gap-4">
          {pending.map((req) => (
            <li key={req.id} className="rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">{req.firstName} {req.lastName}</p>
                  <p className="mt-0.5 break-words text-xs text-ink-muted">{req.email} {req.phone && `· ${req.phone}`}</p>
                  {!req.masked && <p className="mt-1 text-sm font-semibold text-ink">{req.subject}</p>}
                  {!req.masked && <p className="mt-1 whitespace-pre-line text-sm text-ink-muted">{req.message}</p>}
                </div>
                <span className="shrink-0 text-xs text-ink-muted">
                  {new Date(req.createdAt).toLocaleDateString("fr-FR")}
                </span>
              </div>
              <div className="mt-3 border-t border-line pt-3">
                {expanded === req.id ? (
                  <QualifyForm
                    req={req}
                    churchId={churchId}
                    onCancel={() => setExpanded(null)}
                    onDone={(id) => { setRequests((prev) => prev.filter((r) => r.id !== id)); setExpanded(null); }}
                  />
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setExpanded(req.id)}>
                    Traiter la demande
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}

      {others.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink">Autres demandes</h3>
          <ul className="flex flex-col gap-2">
            {others.map((req) => (
              <li key={req.id}>
                <Link href={paths.care.requestDetail(req.id)} className={rowLinkClasses}>
                  <div className="min-w-0">
                    <p className="font-semibold text-ink">{req.firstName} {req.lastName}</p>
                    <p className="text-xs text-ink-muted">{new Date(req.createdAt).toLocaleDateString("fr-FR")}</p>
                  </div>
                  <span className="flex shrink-0 items-center gap-1">
                    <StatusChip tone={REQUEST_STATUS_TONES[req.status] ?? "neutral"}>
                      {REQUEST_STATUS_LABELS[req.status] ?? req.status}
                    </StatusChip>
                    <ChevronRight aria-hidden="true" className="size-4 text-ink-subtle" strokeWidth={1.75} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}


/**
 * Soins pastoraux (spec 100) : les demandes de rendez-vous seulement. Le suivi des nouveaux
 * convertis a rejoint le bloc Intégration (Personnes › Intégration › Nouveaux convertis).
 */
export default function CareTabs({ requests, churchId }: Props) {
  return (
    <div>
      <p className="mb-4 text-sm text-ink-muted">
        Le suivi des nouveaux convertis se trouve désormais dans{" "}
        <Link href={paths.integration.converts()} className="font-semibold text-brand-text underline">
          Personnes › Intégration › Nouveaux convertis
        </Link>
        .
      </p>
      <RequestsTab requests={requests} churchId={churchId} />
    </div>
  );
}
