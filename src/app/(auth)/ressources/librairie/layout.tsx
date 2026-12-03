import type { ReactNode } from "react";
import Alert from "@/components/ui/Alert";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { bookshopImportState, importBannerText } from "@/modules/bookshop";
import { getBookshopAccess, hasBookshopAccess } from "@/modules/bookshop/auth";
import { BookshopModeProvider } from "./_components/BookshopMode";

/**
 * Bandeau « Mode reprise » (spec 097, lots 2 et 8a) : tant que la bascule depuis eLib n'est pas
 * prononcée, la librairie se consulte pour la recette mais rien ne peut y être saisi ; les écrans
 * ne proposent alors aucun geste d'écriture. Affiché seulement à qui a déjà accès à la
 * librairie : il ne doit pas en révéler l'existence.
 */
export default async function BookshopLayout({ children }: { readonly children: ReactNode }) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  const state = churchId && hasBookshopAccess(await getBookshopAccess(session, churchId)) ? await bookshopImportState(churchId) : null;
  if (!state?.importing) return <BookshopModeProvider writable>{children}</BookshopModeProvider>;
  const when = state.importedAt ? new Date(state.importedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" }) : null;
  const todo = importBannerText(state.report);
  return (
    <BookshopModeProvider writable={false}>
      <Alert tone="info" title="Reprise depuis eLib en cours." className="mb-4">
        Consultation seulement jusqu&apos;à la bascule.
        {todo && ` ${todo}`}
        {when && ` Dernière reprise le ${when}.`}
      </Alert>
      {children}
    </BookshopModeProvider>
  );
}
