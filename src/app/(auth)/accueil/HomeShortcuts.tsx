import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { homeShortcuts, type HomeShortcut, type HomeShortcutsInput, type HomeTodoQueue } from "@/lib/home-shortcuts";

/**
 * Raccourcis de l'Accueil (spec 093). La liste vient de `homeShortcuts` ; ce composant attend
 * seulement les files « À traiter » déjà lancées par la page (même promesse que le bloc), pour
 * retirer l'écran d'une file non vide. Aucune requête ici.
 */

export function ShortcutsSection({ shortcuts }: { readonly shortcuts: readonly HomeShortcut[] }) {
  if (shortcuts.length === 0) return null;
  return (
    <section aria-labelledby="today-shortcuts" className="flex flex-col gap-3">
      <h2 id="today-shortcuts" className="font-display text-[17px] font-semibold leading-6 text-ink">
        Raccourcis
      </h2>
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-1">
        {shortcuts.map((s) => (
          <li key={s.key} className="min-w-0">
            <Link
              href={s.href}
              className="flex min-h-16 items-center gap-3 rounded-card border border-line bg-surface px-4 py-3 shadow-card transition-colors duration-120 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-control bg-brand-soft text-brand-text">
                <s.icon aria-hidden="true" className="size-5" strokeWidth={1.75} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] font-semibold leading-[22px] text-ink">{s.label}</span>
                <span className="block truncate text-[13px] leading-[18px] text-ink-muted">{s.description}</span>
              </span>
              <ChevronRight aria-hidden="true" className="size-4 shrink-0 text-ink-subtle" strokeWidth={1.75} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default async function HomeShortcuts({
  input,
  queues,
}: {
  readonly input: Omit<HomeShortcutsInput, "todoQueues">;
  readonly queues: Promise<readonly HomeTodoQueue[]>;
}) {
  const todoQueues = await queues.catch(() => []);
  return <ShortcutsSection shortcuts={homeShortcuts({ ...input, todoQueues })} />;
}
