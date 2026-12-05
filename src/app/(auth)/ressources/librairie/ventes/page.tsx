import PageHeader from "@/components/ui/PageHeader";
import { parisParts } from "@/lib/paris-time";
import { currentSession, dailySyncOf, listSales, listSessions, outsideSessionDays } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import SalesClient from "./SalesClient";
import { DAY_PREFIX, OUTSIDE_SESSION } from "./_outside";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ session?: string }> }) {
  const { churchId, access, writable } = await requireBookshopPage("ventes");
  const [sessions, open, days] = await Promise.all([listSessions(churchId), currentSession(churchId), outsideSessionDays(churchId)]);
  const wanted = (await searchParams).session ?? "";
  // Ventes sans session (reprise d'eLib, commandes entre églises) : lues journée par journée.
  const day = wanted.startsWith(DAY_PREFIX)
    ? (days.find((d) => d.date === wanted.slice(DAY_PREFIX.length)) ?? null)
    : wanted === OUTSIDE_SESSION || (!sessions.length && days.length)
      ? (days[0] ?? null)
      : null;
  const selected = day ? null : (sessions.find((s) => s.id === wanted) ?? sessions[0] ?? null);
  const sessionDay = selected ? parisParts(new Date(selected.openedAt)).day : null;
  const [sales, sessionSync] = await Promise.all([
    day ? listSales(churchId, { sessionId: null, day: day.date }) : selected ? listSales(churchId, { sessionId: selected.id }) : [],
    sessionDay ? dailySyncOf(churchId, sessionDay) : null,
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Ventes" description="Sessions de caisse et journées de vente, ventes et avoirs. Une vente ne se modifie pas : une erreur se corrige par un avoir." />
      <SalesClient
        sessions={sessions}
        days={days}
        selectedId={day ? `${DAY_PREFIX}${day.date}` : (selected?.id ?? null)}
        sessionDay={sessionDay ? { date: sessionDay, sync: sessionSync } : null}
        sales={sales}
        openSessionId={open?.id ?? null}
        canSell={writable && (access.sell || access.manage)}
        canManage={writable && access.manage}
        canLink={writable && access.treasury}
      />
    </div>
  );
}
