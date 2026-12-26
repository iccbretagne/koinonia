"use client";

import { useEffect, useId, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Download, Pencil, Plus, Send, Trash2 } from "lucide-react";
import {
  Alert,
  Button,
  Checkbox,
  ConfirmModal,
  EmptyState,
  Input,
  Modal,
  PageHeader,
  Select,
  Textarea,
  buttonClasses,
  useToast,
} from "@/components/ui";
import { paths } from "@/lib/paths";
import { PASTORAL_NOTE_KINDS, PASTORAL_NOTE_KIND_LABELS, type PastoralNoteKindValue } from "@/modules/care/schemas";
import ExportPanel from "../ExportPanel";

interface Note {
  id: string;
  heldOn: string;
  kind: PastoralNoteKindValue;
  body: string;
  prayer: string | null;
  transmittedBy: string | null;
  transmittedAt: string | null;
}

interface Contact {
  id: string;
  churchId: string;
  name: string;
  notes: Note[];
}

const day = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString("fr-FR", { timeZone: "UTC" });
const today = () => new Date().toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

async function send(url: string, method: string, body?: unknown): Promise<string | null> {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return null;
    const d = await res.json().catch(() => ({}));
    return d.error || "Erreur lors de l'enregistrement";
  } catch {
    return "Erreur réseau";
  }
}

function NoteForm({
  initial,
  onSubmit,
  onCancel,
  submitLabel,
}: Readonly<{
  initial?: Note;
  onSubmit: (v: { heldOn: string; kind: PastoralNoteKindValue; body: string; prayer?: string }) => Promise<string | null>;
  onCancel: () => void;
  submitLabel: string;
}>) {
  const uid = useId();
  const [heldOn, setHeldOn] = useState(initial?.heldOn ?? today());
  const [kind, setKind] = useState<PastoralNoteKindValue>(initial?.kind ?? "RENDEZ_VOUS");
  const [body, setBody] = useState(initial?.body ?? "");
  const [prayer, setPrayer] = useState(initial?.prayer ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit() {
    setSaving(true);
    setError(await onSubmit({ heldOn, kind, body, prayer: prayer.trim() || undefined }));
    setSaving(false);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <Input id={`${uid}-date`} type="date" label="Date de l'entretien" required value={heldOn} onChange={(e) => setHeldOn(e.target.value)} />
        <Select
          id={`${uid}-kind`}
          label="Type"
          value={kind}
          onChange={(e) => setKind(e.target.value as PastoralNoteKindValue)}
          options={PASTORAL_NOTE_KINDS.map((k) => ({ value: k, label: PASTORAL_NOTE_KIND_LABELS[k] }))}
        />
      </div>
      <Textarea id={`${uid}-body`} label="Compte rendu" required rows={6} value={body} onChange={(e) => setBody(e.target.value)} maxLength={20000} />
      <Textarea id={`${uid}-prayer`} label="Sujets de prière (facultatif)" rows={3} value={prayer} onChange={(e) => setPrayer(e.target.value)} maxLength={5000} />
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="secondary" onClick={onCancel} disabled={saving}>
          Annuler
        </Button>
        <Button onClick={submit} disabled={saving || !body.trim() || !heldOn}>
          {saving ? "Enregistrement…" : submitLabel}
        </Button>
      </div>
    </div>
  );
}

function TransmitModal({
  churchId,
  noteIds,
  open,
  onClose,
  onDone,
}: Readonly<{ churchId: string; noteIds: string[]; open: boolean; onClose: () => void; onDone: () => void }>) {
  const uid = useId();
  const [recipients, setRecipients] = useState<{ id: string; name: string }[] | null>(null);
  const [recipient, setRecipient] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || recipients) return;
    fetch(`/api/care/notebook/recipients?churchId=${encodeURIComponent(churchId)}`)
      .then((r) => (r.ok ? r.json() : []))
      .then(setRecipients)
      .catch(() => setRecipients([]));
  }, [open, recipients, churchId]);

  async function submit() {
    setSending(true);
    const err = await send("/api/care/notebook/transmit", "POST", { noteIds, recipientUserId: recipient });
    setSending(false);
    if (err) setError(err);
    else onDone();
  }

  return (
    <Modal open={open} onClose={onClose} title="Transmettre à un autre accompagnant">
      <div className="flex flex-col gap-4">
        <p className="text-sm text-ink-muted">
          {noteIds.length > 1 ? `Les ${noteIds.length} notes sélectionnées seront copiées` : "La note sélectionnée sera copiée"} dans
          le carnet de la personne choisie. Vous gardez les vôtres ; elle est prévenue sans que le contenu figure dans la
          notification.
        </p>
        {recipients && recipients.length === 0 ? (
          <Alert tone="info">Aucun autre accompagnant dans l&apos;église.</Alert>
        ) : (
          <Select
            id={`${uid}-recipient`}
            label="Destinataire"
            placeholder={recipients ? "Choisir…" : "Chargement…"}
            value={recipient}
            onChange={(e) => setRecipient(e.target.value)}
            options={(recipients ?? []).map((r) => ({ value: r.id, label: r.name }))}
          />
        )}
        {error && <Alert tone="danger">{error}</Alert>}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={sending}>
            Annuler
          </Button>
          <Button onClick={submit} disabled={sending || !recipient}>
            {sending ? "Transmission…" : "Transmettre"}
          </Button>
        </div>
      </div>
    </Modal>
  );
}

export default function ContactClient({ contact, canTransmit }: Readonly<{ contact: Contact; canTransmit: boolean }>) {
  const router = useRouter();
  const toast = useToast();
  const uid = useId();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Note | null>(null);
  const [deletingContact, setDeletingContact] = useState(false);
  const [busy, setBusy] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(contact.name);
  const [renameError, setRenameError] = useState<string | null>(null);
  const [selected, setSelected] = useState<string[]>([]);
  const [transmitting, setTransmitting] = useState(false);
  const [exporting, setExporting] = useState(false);

  const base = `/api/care/notebook`;

  async function rename() {
    const err = await send(`${base}/contacts/${contact.id}`, "PATCH", { name });
    if (err) setRenameError(err);
    else {
      setRenaming(false);
      router.refresh();
    }
  }

  async function removeNote() {
    if (!deleting) return;
    setBusy(true);
    const err = await send(`${base}/notes/${deleting.id}`, "DELETE");
    setBusy(false);
    setDeleting(null);
    if (err) toast.error(err);
    else router.refresh();
  }

  async function removeContact() {
    setBusy(true);
    const err = await send(`${base}/contacts/${contact.id}`, "DELETE");
    setBusy(false);
    if (err) {
      setDeletingContact(false);
      toast.error(err);
    } else router.push(paths.care.notebook());
  }

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={paths.care.notebook()} className={`${buttonClasses("ghost", "sm")} mb-2`}>
        <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Mes entretiens
      </Link>
      {renaming ? (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-end">
          <Input id={`${uid}-name`} label="Nom" value={name} onChange={(e) => setName(e.target.value)} maxLength={200} error={renameError ?? undefined} />
          <div className="flex gap-2">
            <Button size="sm" variant="secondary" onClick={() => { setRenaming(false); setName(contact.name); }}>
              Annuler
            </Button>
            <Button size="sm" onClick={rename} disabled={!name.trim()}>
              Enregistrer
            </Button>
          </div>
        </div>
      ) : (
        <PageHeader
          className="mb-4"
          title={contact.name}
          description="Notes d'entretien confidentielles, lues par vous seul."
          actions={
            <>
              <Button size="sm" variant="ghost" onClick={() => setRenaming(true)}>
                <Pencil aria-hidden="true" className="size-4" strokeWidth={1.75} />
                Renommer
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setExporting((v) => !v)} aria-expanded={exporting}>
                <Download aria-hidden="true" className="size-4" strokeWidth={1.75} />
                Exporter
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeletingContact(true)}>
                <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.75} />
                Retirer
              </Button>
            </>
          }
        />
      )}

      {exporting && (
        <section className="mb-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Exporter en PDF</h2>
          <ExportPanel churchId={contact.churchId} contactIds={[contact.id]} />
        </section>
      )}

      <div className="mb-4 flex flex-wrap gap-2">
        {!adding && (
          <Button onClick={() => { setAdding(true); setEditing(null); }}>
            <Plus aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Nouvelle note
          </Button>
        )}
        {canTransmit && selected.length > 0 && (
          <Button variant="secondary" onClick={() => setTransmitting(true)}>
            <Send aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Transmettre ({selected.length})
          </Button>
        )}
      </div>

      {adding && (
        <section className="mb-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
          <h2 className="mb-3 text-sm font-semibold text-ink">Nouvelle note</h2>
          <NoteForm
            submitLabel="Enregistrer la note"
            onCancel={() => setAdding(false)}
            onSubmit={async (v) => {
              const err = await send(`${base}/contacts/${contact.id}/notes`, "POST", v);
              if (!err) {
                setAdding(false);
                router.refresh();
              }
              return err;
            }}
          />
        </section>
      )}

      {contact.notes.length === 0 ? (
        !adding && (
          <div className="rounded-card border border-line bg-surface">
            <EmptyState size="sm" title="Aucune note pour le moment" />
          </div>
        )
      ) : (
        <ul className="flex flex-col gap-3">
          {contact.notes.map((n) => (
            <li key={n.id} className="rounded-card border border-line bg-surface p-4 shadow-card md:p-5">
              {editing === n.id ? (
                <NoteForm
                  initial={n}
                  submitLabel="Enregistrer"
                  onCancel={() => setEditing(null)}
                  onSubmit={async (v) => {
                    const err = await send(`${base}/notes/${n.id}`, "PATCH", v);
                    if (!err) {
                      setEditing(null);
                      router.refresh();
                    }
                    return err;
                  }}
                />
              ) : (
                <>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      {canTransmit && (
                        <Checkbox
                          aria-label={`Sélectionner la note du ${day(n.heldOn)}`}
                          checked={selected.includes(n.id)}
                          onChange={() =>
                            setSelected((prev) => (prev.includes(n.id) ? prev.filter((x) => x !== n.id) : [...prev, n.id]))
                          }
                        />
                      )}
                      <div>
                        <p className="font-semibold text-ink">{day(n.heldOn)}</p>
                        <p className="text-xs text-ink-muted">{PASTORAL_NOTE_KIND_LABELS[n.kind]}</p>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="ghost" onClick={() => { setEditing(n.id); setAdding(false); }}>
                        Modifier
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setDeleting(n)}>
                        Supprimer
                      </Button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-line break-words text-sm text-ink">{n.body}</p>
                  {n.prayer && (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">Sujets de prière</p>
                      <p className="mt-1 whitespace-pre-line break-words text-sm text-ink">{n.prayer}</p>
                    </div>
                  )}
                  {n.transmittedBy && n.transmittedAt && (
                    <p className="mt-3 text-xs text-ink-muted">
                      Transmise par {n.transmittedBy} le {day(n.transmittedAt)}
                    </p>
                  )}
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmModal
        open={!!deleting}
        title="Supprimer cette note ?"
        message="La note sera définitivement effacée."
        confirmLabel="Supprimer la note"
        confirmingLabel="Suppression…"
        confirming={busy}
        onConfirm={removeNote}
        onCancel={() => setDeleting(null)}
      />
      <ConfirmModal
        open={deletingContact}
        title={`Retirer ${contact.name} du carnet ?`}
        message={`Ses ${contact.notes.length} note(s) seront définitivement effacées.`}
        confirmLabel="Retirer et effacer"
        confirmingLabel="Suppression…"
        confirming={busy}
        onConfirm={removeContact}
        onCancel={() => setDeletingContact(false)}
      />
      {canTransmit && (
        <TransmitModal
          churchId={contact.churchId}
          noteIds={selected}
          open={transmitting}
          onClose={() => setTransmitting(false)}
          onDone={() => {
            setTransmitting(false);
            setSelected([]);
            toast.success("Notes transmises");
          }}
        />
      )}
    </div>
  );
}
