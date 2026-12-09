"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import Tabs from "@/components/ui/Tabs";

/**
 * Navigation entre les écrans de la librairie (spec 097, lot 8a) : on passe de l'un à l'autre
 * sans repasser par l'accueil. Sur ordinateur, « Librairie » ramène à l'accueil à cartes (sur
 * téléphone, c'est le chevron de la barre supérieure). Absente de l'accueil lui-même, de la
 * caisse et du scanner, qui occupent tout l'écran avec leur propre « Quitter ».
 */
export default function BookshopNav({ homeHref, fullscreenHrefs, tabs }: { readonly homeHref: string; readonly fullscreenHrefs: readonly string[]; readonly tabs: readonly { href: string; label: string }[] }) {
  const pathname = usePathname();
  if (pathname === homeHref || fullscreenHrefs.some((h) => pathname.startsWith(h)) || tabs.length < 2) return null;
  return (
    <div className="mb-6 flex flex-col gap-2 print:hidden">
      <Link
        href={homeHref}
        className="hidden min-h-11 items-center gap-1 self-start rounded-control pr-2 text-sm font-semibold text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus md:inline-flex"
      >
        <ChevronLeft aria-hidden="true" className="size-4" /> Librairie
      </Link>
      <Tabs tabs={tabs} ariaLabel="Écrans de la librairie" />
    </div>
  );
}
