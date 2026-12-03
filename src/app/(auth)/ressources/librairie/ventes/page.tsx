import PageHeader from "@/components/ui/PageHeader";
import { currentSession, listSales, listSessions } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import SalesClient from "./SalesClient";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ session?: string }> }) {
  const { churchId, access, writable } = await requireBookshopPage("ventes");
  const [sessions, open] = await Promise.all([listSessions(churchId), currentSession(churchId)]);
  const wanted = (await searchParams).session;
  const selected = sessions.find((s) => s.id === wanted) ?? sessions[0] ?? null;
  const sales = selected ? await listSales(churchId, { sessionId: selected.id }) : [];
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ventes" description="Sessions de caisse, ventes et avoirs. Une vente ne se modifie pas : une erreur se corrige par un avoir." />
      <SalesClient
        sessions={sessions}
        selectedId={selected?.id ?? null}
        sales={sales}
        openSessionId={open?.id ?? null}
        canSell={writable && (access.sell || access.manage)}
        canManage={writable && access.manage}
      />
    </div>
  );
}
