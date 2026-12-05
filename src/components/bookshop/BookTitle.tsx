import StatusChip from "@/components/ui/StatusChip";
import { bookVolumeLabel } from "@/modules/bookshop/schemas";

/**
 * Titre d'un livre de la librairie (spec 097, lot 8e) : le titre se coupe, jamais le tome, porté
 * par une pastille qui ne rétrécit pas — deux tomes d'une série se distinguent sans la
 * couverture, même sur téléphone. La série suit, en texte secondaire. Commun à tous les écrans.
 */
export default function BookTitle({
  title,
  series,
  volume,
  lines = 1,
  className = "",
}: {
  readonly title: string;
  readonly series?: string | null;
  readonly volume?: string | null;
  /** 1 : une ligne coupée (listes) ; 2 : deux lignes au plus (cartes). */
  readonly lines?: 1 | 2;
  readonly className?: string;
}) {
  const label = bookVolumeLabel(volume);
  return (
    <span className={`flex min-w-0 flex-col ${className}`}>
      <span className="flex min-w-0 items-start gap-1.5">
        <span className={`min-w-0 font-semibold leading-snug text-ink ${lines === 1 ? "truncate" : "line-clamp-2"}`}>{title}</span>
        {label && (
          <StatusChip tone="brand" className="shrink-0 whitespace-nowrap">
            {label}
          </StatusChip>
        )}
      </span>
      {series && <span className="truncate text-sm text-ink-muted">Série : {series}</span>}
    </span>
  );
}
