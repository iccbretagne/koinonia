import type { ReactNode } from "react";
import { getCurrentChurchId, requireAuth } from "@/lib/auth";
import { getFinanceContext, steeredChurches } from "@/lib/finance-access";
import { steeringPages } from "@/lib/finance-pages";
import { prisma } from "@/lib/prisma";
import FinanceChurchBar from "./FinanceChurchBar";

/**
 * Espace Finances (spec 107) : quand la personne tient aussi les comptes d'autres églises, un
 * bandeau dit toujours lesquels sont affichés et permet d'en changer. Les autres ne voient rien de
 * plus. Le reste de l'application reste dans l'église courante.
 */
export default async function FinancesLayout({ children }: { readonly children: ReactNode }) {
  const session = await requireAuth();
  const current = await getCurrentChurchId(session);
  const steered = current ? await steeredChurches(session, current) : [];
  if (!current || steered.length === 0) return children;

  const [{ churchId, steering }, own] = await Promise.all([
    getFinanceContext(session),
    prisma.church.findUnique({ where: { id: current }, select: { name: true } }),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <FinanceChurchBar
        key={churchId}
        selected={churchId ?? current}
        steering={steering !== null}
        churches={[
          { id: current, name: own?.name ?? "Votre église", hrefs: null },
          ...steered.map((s) => ({ id: s.churchId, name: s.churchName, hrefs: steeringPages(s.capabilities).map((p) => p.href) })),
        ]}
      />
      {children}
    </div>
  );
}
