import { BookOpen } from "lucide-react";

/**
 * Couverture d'un livre de la librairie (spec 097, lot 8a), au format 2:3. Sans image, une
 * vignette porte le titre — l'objet livre reste reconnaissable, comme dans eLib. Partagée par la
 * vitrine (vue client) et le catalogue (vue gestionnaire) ; tokens sémantiques seulement.
 */
export default function BookCover({
  src,
  title,
  size = "md",
  className = "",
}: {
  readonly src: string | null;
  readonly title: string;
  /** `sm` : vignette de liste ; `md` : carte ; `lg` : fiche. Largeur fluide si `className` la fixe. */
  readonly size?: "sm" | "md" | "lg";
  readonly className?: string;
}) {
  const box = `relative aspect-[2/3] shrink-0 overflow-hidden rounded-chip border border-line bg-surface ${size === "sm" ? "w-12" : ""} ${className}`;
  if (src) {
    return (
      <span className={box}>
        {/* eslint-disable-next-line @next/next/no-img-element -- couverture servie par l'API (droits ou vitrine revérifiés), dimensions libres */}
        <img src={src} alt="" loading="lazy" className="absolute inset-0 size-full object-cover" />
      </span>
    );
  }
  return (
    <span aria-hidden="true" className={`${box} flex flex-col items-center justify-center gap-1 p-1.5 text-center text-ink-subtle`}>
      <BookOpen className={size === "sm" ? "size-4" : "size-6"} />
      {size !== "sm" && <span className={`line-clamp-4 font-display font-semibold leading-tight text-ink-muted ${size === "lg" ? "text-sm" : "text-xs"}`}>{title}</span>}
    </span>
  );
}
