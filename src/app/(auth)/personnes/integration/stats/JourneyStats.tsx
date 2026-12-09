import type { JourneyCohort, MilestoneStat } from "@/modules/integration/schemas";

const pct = (n: number, total: number) => (total > 0 ? Math.round((n / total) * 100) : 0);

function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return new Date(y, m - 1, 15).toLocaleDateString("fr-FR", { month: "short", year: "numeric" });
}

/**
 * Suivi des arrivants (spec 102) : par jalon paramétré, personnes l'ayant atteint ou en cours,
 * détail des étapes et délai médian depuis l'ouverture du dossier ; puis cohortes mensuelles.
 * Aucune donnée nominative.
 */
export default function JourneyStats({
  total,
  stats,
  cohorts,
}: {
  readonly total: number;
  readonly stats: readonly MilestoneStat[];
  readonly cohorts: readonly JourneyCohort[];
}) {
  return (
    <section className="mt-8 flex flex-col gap-4 rounded-card border border-line bg-surface p-4 shadow-card md:p-5" aria-labelledby="journey-stats-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="journey-stats-title" className="font-display text-[17px] font-semibold text-ink">
          Suivi des arrivants
        </h2>
        <p className="text-sm text-ink-muted">
          {total} dossier{total > 1 ? "s" : ""} de suivi
        </p>
      </div>

      {stats.length === 0 ? (
        <p className="text-sm text-ink-muted">Aucun jalon paramétré.</p>
      ) : (
        <ul className="flex flex-col gap-4">
          {stats.map((s) => (
            <li key={s.id} className="flex flex-col gap-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-ink">{s.label}</span>
                <span className="text-ink-muted">
                  <span className="font-semibold tabular-nums text-ink">{s.done}</span> atteint{s.done > 1 ? "s" : ""} ({pct(s.done, total)} %)
                  {s.steps.length > 0 && <> · {s.partial} en cours</>}
                  {s.medianDays !== null && <> · médiane {s.medianDays} j</>}
                </span>
              </div>
              <div
                className="flex h-3 overflow-hidden rounded-full bg-surface-sunken"
                role="img"
                aria-label={`${s.label} : ${s.done} atteints, ${s.partial} en cours sur ${total}`}
              >
                <span className="h-3 bg-success" style={{ width: `${pct(s.done, total)}%` }} />
                <span className="h-3 bg-warning" style={{ width: `${pct(s.partial, total)}%` }} />
              </div>
              {s.steps.length > 0 && (
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-ink-muted">
                  {s.steps.map((st) => (
                    <li key={st.id}>
                      {st.label} : <span className="font-semibold tabular-nums text-ink">{st.done}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-[13px] text-ink-muted">
        Vert : jalon atteint · orange : jalon à étapes commencé. Délai médian compté depuis l&apos;ouverture du dossier.
      </p>

      {stats.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold text-ink">Par mois d&apos;ouverture du dossier</h3>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] text-sm">
              <thead>
                <tr className="border-b border-line text-left text-ink-muted">
                  <th scope="col" className="py-2 pr-3 font-medium">Mois</th>
                  <th scope="col" className="py-2 pr-3 text-right font-medium">Dossiers</th>
                  {stats.map((s) => (
                    <th key={s.id} scope="col" className="py-2 pr-3 text-right font-medium">
                      {s.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {cohorts.map((c) => (
                  <tr key={c.month} className="border-b border-line last:border-0">
                    <th scope="row" className="py-2 pr-3 text-left font-normal capitalize text-ink">
                      {monthLabel(c.month)}
                    </th>
                    <td className="py-2 pr-3 text-right tabular-nums text-ink">{c.count}</td>
                    {c.done.map((n, i) => (
                      <td key={stats[i].id} className="py-2 pr-3 text-right tabular-nums text-ink">
                        {c.count > 0 ? `${pct(n, c.count)} %` : "–"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}
