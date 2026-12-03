import PageHeader from "@/components/ui/PageHeader";
import { countSalesOutsideSession, currentSession, listSales, listSessions } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import SalesClient from "./SalesClient";
import { OUTSIDE_SESSION } from "./_outside";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ session?: string }> }) {
  const { churchId, access, writable } = await requireBookshopPage("ventes");
  const [sessions, open, outsideCount] = await Promise.all([listSessions(churchId), currentSession(churchId), countSalesOutsideSession(churchId)]);
  const wanted = (await searchParams).session;
  // Ventes sans session (reprise d'eLib, commandes entre églises) : entrée « Hors session ».
  const outside = outsideCount > 0 && (wanted === OUTSIDE_SESSION || !sessions.length);
  const selected = outside ? null : (sessions.find((s) => s.id === wanted) ?? sessions[0] ?? null);
  const sales = outside ? await listSales(churchId, { sessionId: null }) : selected ? await listSales(churchId, { sessionId: selected.id }) : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ventes" description="Sessions de caisse, ventes et avoirs. Une vente ne se modifie pas : une erreur se corrige par un avoir." />
      <SalesClient
        sessions={sessions}
        selectedId={outside ? OUTSIDE_SESSION : (selected?.id ?? null)}
        outsideCount={outsideCount}
        sales={sales}
        openSessionId={open?.id ?? null}
        canSell={writable && (access.sell || access.manage)}
        canManage={writable && access.manage}
      />
    </div>
  );
}
