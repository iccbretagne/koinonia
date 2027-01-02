"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Paperclip } from "lucide-react";
import {
  Alert,
  Button,
  DataTable,
  EmptyState,
  SearchInput,
  Select,
  StatusChip,
  buttonClasses,
  type StatusTone,
} from "@/components/ui";
import { paths } from "@/lib/paths";
import { countByFilter, initialRequestFilter, matchesRequestFilter, type RequestFilter } from "./request-filters";

const TYPE_LABELS: Record<string, string> = {
  EXPENSE_REPORT: "Note de frais",
  BUDGET_ADVANCE: "Avance de budget",
};

const STATUS_LABELS: Record<string, string> = {
  SUBMITTED:  "En attente",
  PROCESSING: "En traitement",
  APPROVED:   "Validée",
  REJECTED:   "Rejetée",
  CANCELLED:  "Annulée",
};

const STATUS_TONES: Record<string, StatusTone> = {
  SUBMITTED:  "warning",
  PROCESSING: "info",
  APPROVED:   "success",
  REJECTED:   "danger",
  CANCELLED:  "neutral",
};

interface Request {
  id: string;
  type: string;
  label: string;
  amount: number | string;
  status: string;
  priority: string | null;
  createdAt: string | Date;
  department: { id: string; name: string } | null;
  submittedBy: { id: string; name: string | null };
  payments: { id: string; amount: number | string; scheduledDate: string | Date; releasedAt: string | Date | null }[];
  _count: { attachments: number };
  /** Justificatifs encore ouverts (spec 078), sinon `null`. */
  justification: { status: string; late: boolean } | null;
  /** Arriéré : versée avant le suivi, justificatifs jamais demandés (compta seulement). */
  claimable?: boolean;
  /** Pièce demandée par la compta et pas encore déposée (spec 086). */
  pieceRequestedAt?: string | Date | null;
  /** Archivée (spec 089) : close d'office, ou à la main sans action de la compta en attente. */
  archived?: boolean;
  /** Navette : caution versée pas encore rendue par le loueur. */
  depositPending?: boolean;
}

interface Stats {
  submitted: number;
  processing: number;
  approved: number;
  rejected: number;
  totalAmount: number;
  pendingPayments: number;
  toJustify: number;
}

interface Props {
  readonly requests: Request[];
  readonly stats: Stats;
  readonly canManage: boolean;
  readonly currentUserId: string;
  /** Filtre à l'ouverture (`?filtre=justifier`, liste fermée). */
  readonly initialStatusFilter?: string;
}

/** Pastille des justificatifs (spec 078). */
function JustificationPill({ j, claimable }: { readonly j: Request["justification"]; readonly claimable?: boolean }) {
  if (!j) {
    return claimable ? <StatusChip tone="neutral">Justificatifs non demandés</StatusChip> : null;
  }
  let label = "Justificatifs attendus";
  let tone: StatusTone = "warning";
  if (j.late) { label = "Justificatifs en retard"; tone = "danger"; }
  else if (j.status === "SUBMITTED") { label = "Justificatifs à vérifier"; tone = "info"; }
  else if (j.status === "RETURN_DUE") label = "Reliquat à rendre";
  return <StatusChip tone={tone}>{label}</StatusChip>;
}

/** Ordre du filtre « À justifier » : retards, à vérifier, reliquats, puis le reste. */
function justifyRank(j: Request["justification"]) {
  if (!j) return 9;
  if (j.late) return 0;
  if (j.status === "SUBMITTED") return 1;
  if (j.status === "RETURN_DUE") return 2;
  return 3;
}

function daysSince(d: Date | string) {
  return Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
}

function fmtAmount(n: number | string) {
  return Number(n).toLocaleString("fr-FR", { style: "currency", currency: "EUR" });
}

type Tile = { filter: RequestFilter; label: string; hint: string; tone: string };

/** Cases du haut : chacune ouvre sa liste (demande de la compta, décembre 2026). */
function tilesFor(canManage: boolean): Tile[] {
  return [
    canManage
      ? { filter: "TODO", label: "À traiter", hint: "À prendre en charge ou valider", tone: "text-brand-text" }
      : { filter: "TODO", label: "En attente", hint: "Pas encore validées par la compta", tone: "text-brand-text" },
    { filter: "TO_PAY", label: "À verser", hint: "Tranches pas encore remises", tone: "text-info" },
    { filter: "PIECE", label: "Pièce demandée", hint: "En attente du demandeur", tone: "text-warning" },
    { filter: "JUSTIFY", label: "À justifier", hint: "Factures après versement", tone: "text-warning" },
    { filter: "APPROVED", label: "Validées", hint: "Hors archives", tone: "text-success" },
    { filter: "REJECTED", label: "Rejetées", hint: "Avec leur motif", tone: "text-danger" },
  ];
}

const LIST_TITLES: Record<RequestFilter, string> = {
  TODO: "À traiter",
  TO_PAY: "À verser",
  PIECE: "Pièce demandée",
  JUSTIFY: "À justifier",
  APPROVED: "Validées",
  REJECTED: "Rejetées",
  CANCELLED: "Annulées",
  ARCHIVED: "Archivées",
  ARREARS: "Arriéré",
  DEPOSIT: "Cautions à rendre",
  ALL: "Toutes les demandes",
};

const TYPE_OPTIONS = [
  { value: "", label: "Tous types" },
  { value: "EXPENSE_REPORT", label: "Notes de frais" },
  { value: "BUDGET_ADVANCE", label: "Avances de budget" },
];

export default function AccountingDashboard({ requests, stats, canManage, currentUserId, initialStatusFilter = "" }: Props) {
  const [statusFilter, setStatusFilter] = useState<RequestFilter>(() => initialRequestFilter(initialStatusFilter, canManage));
  const [typeFilter, setTypeFilter] = useState("");
  const [search, setSearch] = useState("");
  const router = useRouter();
  const [claiming, setClaiming] = useState<string | null>(null);
  const counts = useMemo(() => countByFilter(requests), [requests]);
  const arrears = useMemo(() => requests.filter((r) => r.claimable), [requests]);

  /** Réclame les justificatifs de tout l'arriéré, une demande après l'autre (spec 078). */
  async function claimAll() {
    let done = 0;
    let failed = 0;
    for (const r of arrears) {
      setClaiming(`${done + failed + 1} / ${arrears.length}`);
      const res = await fetch(`/api/accounting/requests/${r.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "claimJustification" }),
      }).catch(() => null);
      if (res?.ok) done++;
      else failed++;
    }
    setClaiming(failed ? `${done} ${done > 1 ? "réclamées" : "réclamée"}, ${failed} en échec` : null);
    setStatusFilter("JUSTIFY");
    router.refresh();
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = requests.filter((r) => {
      if (!matchesRequestFilter(r, statusFilter)) return false;
      if (typeFilter && r.type !== typeFilter) return false;
      if (q) {
        const hay = `${r.label} ${r.department?.name ?? ""} ${r.submittedBy.name ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return statusFilter === "JUSTIFY" ? list.sort((a, b) => justifyRank(a.justification) - justifyRank(b.justification)) : list;
  }, [requests, statusFilter, typeFilter, search]);

  const tiles = tilesFor(canManage);
  const moreLists: RequestFilter[] = [
    "ALL", "CANCELLED", "ARCHIVED",
    ...(arrears.length > 0 ? ["ARREARS" as const] : []),
    ...(counts.DEPOSIT > 0 ? ["DEPOSIT" as const] : []),
  ];
  const narrowing = typeFilter !== "" || search.trim() !== "";
  const total = counts[statusFilter];

  return (
    <div className="flex flex-col gap-5">

      {/* Cases : chacune ouvre sa liste */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Choisir une liste">
        {tiles.map((t) => {
          const on = statusFilter === t.filter;
          return (
            <button
              key={t.filter}
              type="button"
              onClick={() => setStatusFilter(t.filter)}
              aria-pressed={on}
              className={`flex min-h-24 flex-col items-start gap-0.5 rounded-card p-3 text-left transition-colors duration-120 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:p-4 ${
                on ? "border-2 border-brand bg-brand-soft" : "border border-line bg-surface shadow-card hover:bg-surface-sunken"
              }`}
            >
              <span className={`text-2xl font-bold tabular-nums ${t.tone}`}>{counts[t.filter]}</span>
              <span className="font-display text-[14px] font-semibold leading-5 text-ink">{t.label}</span>
              <span className="text-[13px] leading-[18px] text-ink-muted">{t.hint}</span>
            </button>
          );
        })}
      </div>

      {/* Titre de la liste, type et recherche */}
      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <h2 className="flex items-baseline gap-2 font-display text-[17px] font-semibold leading-6 text-ink">
          {LIST_TITLES[statusFilter]}
          <span className="font-body text-[14px] font-normal text-ink-muted">
            {total} demande{total > 1 ? "s" : ""}
          </span>
        </h2>
        <div className="flex gap-2 md:ml-auto">
          <Select
            label="Type de demande"
            hideLabel
            options={TYPE_OPTIONS}
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="w-40 shrink-0"
          />
          <SearchInput
            aria-label="Rechercher une demande"
            placeholder="Rechercher…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="min-w-0 flex-1 md:w-56 md:flex-none"
          />
        </div>
      </div>

      {statusFilter === "ARREARS" && arrears.length > 0 && (
        <Alert
          tone="warning"
          action={
            <Button type="button" variant="secondary" onClick={claimAll} disabled={claiming?.includes("/") ?? false}>
              {claiming?.includes("/") ? `Envoi ${claiming}…` : `Réclamer les justificatifs (${arrears.length})`}
            </Button>
          }
        >
          Ces demandes ont été versées avant la mise en service du suivi : aucun justificatif n&apos;a été demandé.
          En les réclamant, chaque demandeur est prévenu, puis relancé chaque semaine.
          {claiming && !claiming.includes("/") && <span className="mt-1 block font-semibold text-danger">{claiming}</span>}
        </Alert>
      )}

      {/* Liste */}
      <DataTable
        data={filtered}
        emptyState={
          narrowing ? (
            <EmptyState
              size="sm"
              title="Aucune demande pour cette recherche"
              action={
                <Button type="button" variant="secondary" onClick={() => { setTypeFilter(""); setSearch(""); }}>
                  Effacer la recherche
                </Button>
              }
            />
          ) : (
            <EmptyState
              size="sm"
              title={statusFilter === "TODO" && canManage ? "Rien à traiter pour le moment" : "Aucune demande dans cette liste"}
              action={
                statusFilter !== "ALL" ? (
                  <Button type="button" variant="secondary" onClick={() => setStatusFilter("ALL")}>
                    Voir toutes les demandes
                  </Button>
                ) : undefined
              }
            />
          )
        }
        columns={[
          {
            header: "Demande",
            primary: true,
            accessor: (r) => {
              const isOwn = r.submittedBy.id === currentUserId;
              return (
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="max-w-xs truncate font-semibold text-ink">{r.label}</span>
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-normal leading-[18px] text-ink-muted">{TYPE_LABELS[r.type]}</span>
                    {r.priority === "URGENT" && <StatusChip tone="danger">Urgent</StatusChip>}
                    {isOwn && <StatusChip tone="brand">Vous</StatusChip>}
                    <JustificationPill j={r.justification} claimable={r.claimable} />
                    {r.depositPending && <StatusChip tone="warning">Caution à rendre</StatusChip>}
                    {r._count.attachments > 0 && (
                      <span className="inline-flex items-center gap-1 text-[13px] font-normal leading-[18px] text-ink-muted">
                        <Paperclip aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
                        <span className="sr-only">Pièces jointes :</span>
                        {r._count.attachments}
                      </span>
                    )}
                  </span>
                </div>
              );
            },
          },
          { header: "Département", accessor: (r) => <span className="text-ink-muted">{r.department?.name ?? "Personnel"}</span> },
          { header: "Montant", align: "right", accessor: (r) => <span className="whitespace-nowrap font-semibold tabular-nums text-ink">{fmtAmount(r.amount)}</span> },
          {
            header: "Statut",
            accessor: (r) => {
              const pendingPmts = r.payments.filter((p) => !p.releasedAt).length;
              return (
                <div className="flex flex-col items-start gap-0.5">
                  <StatusChip tone={STATUS_TONES[r.status] ?? "neutral"}>{STATUS_LABELS[r.status] ?? r.status}</StatusChip>
                  {pendingPmts > 0 && (
                    <span className="text-[13px] leading-[18px] text-warning">{pendingPmts} paiement{pendingPmts > 1 ? "s" : ""} à confirmer</span>
                  )}
                  {r.pieceRequestedAt && <span className="text-[13px] font-semibold leading-[18px] text-warning">Pièce demandée</span>}
                </div>
              );
            },
          },
          {
            header: "Depuis",
            accessor: (r) => {
              const days = daysSince(r.createdAt);
              return <span className={`text-[13px] tabular-nums ${days >= 7 ? "font-semibold text-warning" : "text-ink-muted"}`}>{days} j</span>;
            },
          },
        ]}
        actions={(r) => (
          <Link href={paths.accounting.request(r.id)} className={`${buttonClasses("ghost", "sm")} whitespace-nowrap`}>
            {canManage && r.status === "SUBMITTED" ? "Prendre en charge" : canManage && r.status === "PROCESSING" ? "Valider" : "Ouvrir"}
            <ChevronRight aria-hidden="true" className="size-4" strokeWidth={1.75} />
          </Link>
        )}
      />

      <div className="flex flex-col gap-2 text-[14px] leading-[22px] text-ink-muted md:flex-row md:items-center md:justify-between">
        <p className="flex flex-wrap items-center gap-x-1">
          Voir aussi :
          {moreLists.filter((f) => f !== statusFilter).map((f, i) => (
            <span key={f} className="inline-flex items-center gap-1">
              {i > 0 && <span aria-hidden="true">·</span>}
              <button
                type="button"
                onClick={() => setStatusFilter(f)}
                className="min-h-11 font-semibold text-brand-text underline underline-offset-2 hover:text-brand-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:min-h-0"
              >
                {LIST_TITLES[f]}{f === "ALL" ? "" : ` (${counts[f]})`}
              </button>
            </span>
          ))}
        </p>
        <p className="md:text-right">Total engagé : <span className="font-semibold tabular-nums text-ink">{fmtAmount(stats.totalAmount)}</span></p>
      </div>
    </div>
  );
}
