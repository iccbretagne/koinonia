import CopyRow from "@/app/donner/_components/CopyRow";
import QrSvg from "@/components/ticketing/QrSvg";
import WhatsAppShare from "@/components/WhatsAppShare";
import Link from "next/link";
import type { BookingRow, EventDetail, SharedLink } from "@/modules/ticketing";
import { AGE_GROUP_LABEL, formatEuros, readinessChecks } from "@/modules/ticketing/schemas";
import OpeningChecklist from "./OpeningChecklist";

function Stat({ label, value, hint }: { readonly label: string; readonly value: string; readonly hint?: string }) {
  return (
    <div>
      <p className="text-[13px] text-ink-muted">{label}</p>
      <p className="text-2xl font-bold text-ink">{value}</p>
      {hint && <p className="text-[13px] text-ink-subtle">{hint}</p>}
    </div>
  );
}

/** Aperçu : places, recettes, inscrits par tarif, options par variante, lien public à partager. */
export default function Overview({
  event,
  bookings,
  link,
  publicQr,
  siteHref = null,
  canConfigure = false,
}: {
  readonly canConfigure?: boolean;
  readonly event: EventDetail;
  readonly bookings: BookingRow[] | null;
  readonly link: SharedLink;
  readonly siteHref?: string | null;
  readonly publicQr: { size: number; path: string };
}) {
  const site = link.primary.kind === "site";
  const remaining = Math.max(0, event.seatsOpen - event.seatsTaken);
  const totals = (bookings ?? []).reduce(
    (acc, b) => ({ paid: acc.paid + b.balances.paid, declared: acc.declared + b.balances.declared, due: acc.due + b.balances.due }),
    { paid: 0, declared: 0, due: 0 }
  );
  const byTariff = new Map<string, number>();
  for (const b of bookings ?? []) {
    for (const p of b.participants.filter((x) => x.status === "ACTIVE")) byTariff.set(p.ageGroup, (byTariff.get(p.ageGroup) ?? 0) + 1);
  }

  return (
    <div className="space-y-6">
      {canConfigure && <OpeningChecklist eventId={event.id} status={event.status} checks={readinessChecks(event)} />}
      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Inscrits" value={`${event.seatsTaken} / ${event.seatsOpen}`} hint={`${remaining} place${remaining > 1 ? "s" : ""} restante${remaining > 1 ? "s" : ""} · jauge ${event.capacity}`} />
        {bookings && <Stat label="Encaissé" value={formatEuros(totals.paid)} hint={`Déclaré ${formatEuros(totals.declared)} · attendu ${formatEuros(totals.due)}`} />}
        {bookings && (
          <Stat
            label="Par tarif"
            value={String(event.seatsTaken)}
            hint={[...byTariff].map(([g, n]) => `${AGE_GROUP_LABEL[g as keyof typeof AGE_GROUP_LABEL]} ${n}`).join(" · ") || "—"}
          />
        )}
      </div>

      {event.options.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-lg font-bold text-ink">Options</h2>
          <ul className="divide-y divide-line rounded-card border border-line bg-surface">
            {event.options.map((o) => (
              <li key={o.id} className="px-4 py-3">
                <div className="flex justify-between gap-3">
                  <span className="font-medium text-ink">
                    {o.label} {!o.active && <span className="text-ink-subtle">(désactivée)</span>}
                  </span>
                  <span className="text-ink">
                    {o.used}
                    {o.stock !== null ? ` / ${o.stock}` : ""}
                  </span>
                </div>
                {o.variants.length > 0 && (
                  <p className="text-[13px] text-ink-muted">{o.variants.map((v) => (v.stock === null ? `${v.label} ${v.used}` : `${v.label} ${v.used}/${v.stock}`)).join(" · ")}</p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-bold text-ink">Lien public</h2>
        {event.status === "DRAFT" && <p className="text-[13px] text-warning">Brouillon : la page publique sera visible une fois les inscriptions ouvertes.</p>}
        <CopyRow
          label={site ? "Site de l'événement, à partager (WhatsApp, affiche…)" : "Adresse à partager (WhatsApp, affiche…)"}
          display={link.primary.url}
          value={link.primary.url}
        />
        {link.registrationUrl && <CopyRow label="Inscription directe (formulaire seul)" display={link.registrationUrl} value={link.registrationUrl} />}
        {link.sitePending && (
          <p className="text-[13px] text-ink-muted">
            Un site est préparé pour cet événement mais il n&apos;est pas encore visible du public : c&apos;est la page d&apos;inscription qui est partagée.
            {siteHref && (
              <>
                {" "}
                <Link href={siteHref} className="font-medium text-brand-text underline">
                  Voir l&apos;onglet Site
                </Link>
              </>
            )}
          </p>
        )}
        <div className="flex justify-end">
          <WhatsAppShare text={invitation(event, link)} copiedMessage="Invitation copiée" />
        </div>
        <div className="flex justify-center">
          <QrSvg qr={publicQr} label={site ? "QR code du site de l'événement" : "QR code de la page d'inscription"} className="size-48" />
        </div>
      </section>
    </div>
  );
}

/** Court message d'invitation à partager sur WhatsApp : titre, date, lieu, site ou lien d'inscription. */
function invitation(event: EventDetail, link: SharedLink): string {
  const date = event.startsAt.toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
  const time = event.startsAt.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });
  const when = `📅 ${date} à ${time}${event.location ? `\n📍 ${event.location}` : ""}`;
  const target = link.primary.kind === "site" ? `Toutes les infos et inscriptions : ${link.primary.url}` : `Inscriptions : ${link.primary.url}`;
  return `*${event.title}*\n${when}\n\n${target}`;
}
