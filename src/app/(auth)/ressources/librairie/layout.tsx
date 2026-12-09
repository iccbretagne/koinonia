import type { ReactNode } from "react";
import Alert from "@/components/ui/Alert";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { bookshopCards, bookshopImportState, importBannerText } from "@/modules/bookshop";
import { getBookshopAccess, hasBookshopAccess } from "@/modules/bookshop/auth";
import { BookshopModeProvider } from "./_components/BookshopMode";
import BookshopNav from "./_components/BookshopNav";

/**
 * Bandeau « Mode reprise » (spec 097, lots 2 et 8a) : tant que la bascule depuis eLib n'est pas
 * prononcée, la librairie se consulte pour la recette mais rien ne peut y être saisi ; les écrans
 * ne proposent alors aucun geste d'écriture. Affiché seulement à qui a déjà accès à la
 * librairie : il ne doit pas en révéler l'existence.
 */
export default async function BookshopLayout({ children }: { readonly children: ReactNode }) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  const access = churchId ? await getBookshopAccess(session, churchId) : null;
  const allowed = !!access && hasBookshopAccess(access);
  const state = allowed && churchId ? await bookshopImportState(churchId) : null;
  // Onglets entre écrans ; masqués sur la caisse et le scanner, qui occupent tout l'écran.
  const nav = allowed ? <BookshopNav homeHref={paths.bookshop()} fullscreenHrefs={[paths.bookshop.caisse(), paths.bookshop.scanner()]} tabs={bookshopCards(access).map((c) => ({ href: c.href, label: c.title }))} /> : null;
  if (!state?.importing) {
    return (
      <BookshopModeProvider writable>
        {nav}
        {children}
      </BookshopModeProvider>
    );
  }
  const when = state.importedAt ? new Date(state.importedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" }) : null;
  const todo = importBannerText(state.report);
  return (
    <BookshopModeProvider writable={false}>
      <Alert tone="info" title="Reprise depuis eLib en cours." className="mb-4">
        Consultation seulement jusqu&apos;à la bascule.
        {todo && ` ${todo}`}
        {when && ` Dernière reprise le ${when}.`}
      </Alert>
      {nav}
      {children}
    </BookshopModeProvider>
  );
}
