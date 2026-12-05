import Link from "next/link";
import type { Session } from "next-auth";
import { ChevronRight, Store } from "lucide-react";
import { registry } from "@/lib/registry";
import { paths } from "@/lib/paths";
import StatusChip from "@/components/ui/StatusChip";
import { buttonClasses } from "@/components/ui/button-classes";
import { bookshopHomeSummary, isBookshopHomeEmpty, type BookshopHomeSummary } from "@/modules/bookshop";
import { getBookshopAccess, hasBookshopAccess } from "@/modules/bookshop/auth";

/**
 * Carte « Librairie » de l'Accueil (spec 097, lot 8d) : l'état de la caisse pour qui la tient, puis
 * ce qui attend une action, chaque ligne menant à son écran. Rien sans accès à la librairie, ni
 * sans caisse à tenir ni rien à faire ; un échec de lecture retire seulement la carte.
 */

const timeFormat = new Intl.DateTimeFormat("fr-FR", { hour: "numeric", minute: "2-digit", timeZone: "Europe/Paris" });

const rowClasses =
  "flex min-h-14 items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-sunken focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-focus";

interface Row {
  readonly key: string;
  readonly label: string;
  readonly count: number;
  readonly href: string;
}

export function bookshopRows(s: BookshopHomeSummary): Row[] {
  const rows: Row[] = [
    { key: "reservations", label: "Réservations à traiter", count: s.reservations, href: paths.bookshop.reservations() },
    { key: "orders", label: "Commandes à préparer", count: s.orders, href: paths.bookshop.commandes() },
    { key: "adjustments", label: "Ajustements à relire", count: s.adjustments, href: paths.bookshop.stock({ onglet: "ajustements" }) },
    { key: "sessions", label: "Journées de caisse à valider", count: s.sessionsToValidate, href: paths.bookshop.ventes() },
  ];
  return rows.filter((r) => r.count > 0);
}

async function load(session: Session, churchId: string): Promise<BookshopHomeSummary | null> {
  if (!registry.has("bookshop")) return null;
  const access = await getBookshopAccess(session, churchId);
  if (!hasBookshopAccess(access)) return null;
  const summary = await bookshopHomeSummary(churchId, access);
  return isBookshopHomeEmpty(summary) ? null : summary;
}

export default async function BookshopHomeCard({ session, churchId }: { readonly session: Session; readonly churchId: string }) {
  const summary = await load(session, churchId).catch(() => null);
  if (!summary) return null;
  const rows = bookshopRows(summary);
  const open = summary.openSession;
  const showCash = summary.cashier || open !== null;

  return (
    <section aria-labelledby="today-bookshop" className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="today-bookshop" className="font-display text-[17px] font-semibold leading-6 text-ink">
          Librairie
        </h2>
        <Link href={paths.bookshop()} className={`${buttonClasses("ghost", "sm")} shrink-0`}>
          Ouvrir la librairie
        </Link>
      </div>
      <ul className="overflow-hidden rounded-card border border-line bg-surface">
        {showCash && (
          <li className="flex flex-wrap items-center gap-3 px-4 py-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-text">
              <Store aria-hidden="true" className="size-5" strokeWidth={1.75} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[15px] font-semibold leading-[22px] text-ink">Caisse</p>
              <p className="text-[13px] leading-[18px] text-ink-muted">
                {open ? `Ouverte depuis ${timeFormat.format(new Date(open.openedAt))}` : "Fermée"}
              </p>
            </div>
            {open ? (
              <StatusChip tone="success" className="shrink-0">
                Ouverte
              </StatusChip>
            ) : null}
            {(open || summary.writable) && (
              <Link href={paths.bookshop.caisse()} className={`${buttonClasses(open ? "primary" : "secondary", "sm")} w-full shrink-0 sm:w-auto`}>
                {open ? "Aller à la caisse" : "Ouvrir la caisse"}
              </Link>
            )}
          </li>
        )}
        {rows.map((r) => (
          <li key={r.key} className="border-t border-line first:border-t-0">
            <Link href={r.href} className={rowClasses}>
              <span className="min-w-0 flex-1 text-[15px] font-semibold leading-[22px] text-ink">{r.label}</span>
              <StatusChip tone="warning" className="shrink-0 tabular-nums">
                {r.count}
              </StatusChip>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
