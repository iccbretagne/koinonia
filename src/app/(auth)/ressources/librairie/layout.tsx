import type { ReactNode } from "react";
import Alert from "@/components/ui/Alert";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { bookshopImportState } from "@/modules/bookshop";
import { getBookshopAccess, hasBookshopAccess } from "@/modules/bookshop/auth";

/**
 * Bandeau « Mode reprise » (spec 097, lot 2) : tant que la bascule depuis eLib n'est pas
 * prononcée, la librairie se consulte pour la recette mais rien ne peut y être saisi. Affiché
 * seulement à qui a déjà accès à la librairie : il ne doit pas en révéler l'existence.
 */
export default async function BookshopLayout({ children }: { readonly children: ReactNode }) {
  const session = await requireAuth();
  const churchId = await getCurrentChurchId(session);
  const state = churchId && hasBookshopAccess(await getBookshopAccess(session, churchId)) ? await bookshopImportState(churchId) : null;
  if (!state?.importing) return children;
  const when = state.importedAt ? new Date(state.importedAt).toLocaleString("fr-FR", { timeZone: "Europe/Paris", dateStyle: "long", timeStyle: "short" }) : null;
  const controls = state.report ? (state.report.ok ? "contrôles conformes" : `contrôles en écart (${state.report.differences} écart(s), ${state.report.blocking} anomalie(s) bloquante(s))`) : null;
  return (
    <>
      <Alert tone="info" title="Mode reprise depuis eLib." className="mb-4">
        Consultation seulement : rien ne peut être saisi jusqu&apos;à la bascule.
        {when && ` Dernière reprise le ${when}`}
        {controls && ` — ${controls}.`}
      </Alert>
      {children}
    </>
  );
}
