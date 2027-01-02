"use client";

import { CalendarDays, CalendarRange, ChartColumn } from "lucide-react";
import Menu from "@/components/ui/Menu";
import Tabs from "@/components/ui/Tabs";
import { paths } from "@/lib/paths";

/**
 * Les vues d'une équipe : trois gestes courants en onglets, qui tiennent sur un téléphone, et les
 * vues d'ensemble (semaine, mois, statistiques) sous « ⋯ ». Aucune vue ne disparaît.
 */
export default function PlanningViewsV2({ deptId, view }: { readonly deptId: string; readonly view: string }) {
  const href = (v: string) => paths.dashboard({ dept: deptId, view: v });
  return (
    <div data-tour="dashboard-actions" className="flex items-center gap-1">
      <div className="min-w-0 flex-1">
        <Tabs
          ariaLabel="Vues du planning"
          tabs={[
            { href: paths.dashboard({ dept: deptId }), label: "Dates", active: view === "event" },
            { href: href("tasks"), label: "Tâches", active: view === "tasks" },
            { href: href("team"), label: "Rendez-vous", active: view === "team" },
          ]}
        />
      </div>
      <Menu
        label="Autres vues du planning"
        items={[
          { label: "Voir la semaine", href: href("week"), icon: CalendarRange },
          { label: "Voir le mois", href: href("month"), icon: CalendarDays },
          { label: "Voir les statistiques", href: paths.dashboard.stats({ dept: deptId }), icon: ChartColumn },
        ]}
      />
    </div>
  );
}
