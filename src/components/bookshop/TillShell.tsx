import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import { LogOut } from "lucide-react";
import ChurchMark from "@/components/ChurchMark";
import Button from "@/components/ui/Button";
import type { ServerAction } from "@/components/AccountActions";
import { STAGING_BUILD_VERSION, STAGING_BANNER_HEADER_OFFSET_CLASS, STICKY_TOP_OFFSET } from "@/lib/env-banner";
import { paths } from "@/lib/paths";
import type { ChurchLogoSources } from "@/modules/core/schemas";

/**
 * Coquille d'une session de caisse (ADR-0037) : la librairie seule, sans menu, recherche, cloche
 * ni assistant — le reste de Koinonia n'est pas ouvert sur l'ordinateur partagé.
 */
export default function TillShell({
  churchLogo,
  seller,
  signOutAction,
  children,
  footer,
}: {
  readonly churchLogo: ChurchLogoSources | null;
  readonly seller: string;
  readonly signOutAction: ServerAction;
  readonly children: ReactNode;
  readonly footer: ReactNode;
}) {
  return (
    <div
      className="flex min-h-dvh flex-col bg-bg [--k-sticky-top:var(--k-sticky-base)]"
      style={{ "--k-sticky-base": STICKY_TOP_OFFSET, "--k-sidebar-width": "0px" } as CSSProperties}
    >
      <header
        className={`sticky z-sticky flex h-14 items-center gap-3 border-b border-line bg-surface px-4 print:hidden md:px-6 ${STAGING_BUILD_VERSION ? STAGING_BANNER_HEADER_OFFSET_CLASS : "top-0"}`}
      >
        <Link href={paths.bookshop()} className="flex min-h-11 items-center gap-2 rounded-chip font-display font-semibold text-ink">
          <ChurchMark logo={churchLogo} className="h-7" />
          Librairie
        </Link>
        <p className="ml-auto min-w-0 truncate text-sm text-ink-muted">Caisse au nom de {seller}</p>
        <form action={signOutAction}>
          <Button type="submit" variant="ghost" size="sm">
            <LogOut aria-hidden="true" className="size-4" /> Se déconnecter
          </Button>
        </form>
      </header>
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 pb-6 pt-4 md:px-6 md:pt-6">{children}</main>
      {footer}
    </div>
  );
}
