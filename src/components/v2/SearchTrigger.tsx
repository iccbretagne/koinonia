"use client";

import { Search } from "lucide-react";
import { useUx } from "./UxContext";

/** Champ d'appel de la recherche : un appui ouvre « Que voulez-vous faire ? » en plein écran. */
export default function SearchTrigger({ onOpen, className = "" }: { readonly onOpen?: () => void; readonly className?: string }) {
  const { openSearch } = useUx();
  return (
    <button
      type="button"
      onClick={() => {
        onOpen?.();
        openSearch();
      }}
      className={`flex min-h-13 w-full cursor-pointer items-center gap-3 rounded-card border border-control-line bg-surface px-4 text-left text-base text-ink-muted
        transition-colors duration-120 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus ${className}`}
    >
      <Search aria-hidden="true" className="size-5 shrink-0 text-brand-text" strokeWidth={2} />
      Que voulez-vous faire ?
    </button>
  );
}
