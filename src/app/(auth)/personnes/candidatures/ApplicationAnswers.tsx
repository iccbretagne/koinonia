import type { ApplicationSheet, SheetItem } from "@/modules/serving";

/**
 * Réponses de la fiche, partagées par la vue PVS/département et la vue du STAR (D8). Depuis la
 * spec 103, rendues à partir du modèle de fiche calculé sur la version remplie : une fiche reçue
 * s'affiche toujours comme à son envoi.
 */
export type Answers = {
  readonly id: string;
  readonly firstName: string;
  readonly lastName: string;
  readonly sheet: ApplicationSheet;
};

function Item({ item }: { readonly item: SheetItem }) {
  return (
    <div className={item.wide ? "sm:col-span-2" : undefined}>
      <dt className="text-[13px] text-ink-muted">{item.label}</dt>
      <dd className="text-sm text-ink whitespace-pre-line break-words">{item.value}</dd>
    </div>
  );
}

export default function ApplicationAnswers({ app }: { readonly app: Answers }) {
  return (
    <div className="space-y-4">
      <section className="flex flex-col-reverse sm:flex-row gap-4 sm:items-start">
        <dl className="flex-1 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
          {app.sheet.identity.map((i, n) => (
            <div key={`${n}-${i.label}`}>
              <dt className="text-[13px] text-ink-muted">{i.label}</dt>
              <dd className="text-sm text-ink">{i.value}</dd>
            </div>
          ))}
        </dl>
        {/* eslint-disable-next-line @next/next/no-img-element -- photo privée servie par une route authentifiée, sans cache */}
        <img
          src={`/api/serving/applications/${app.id}/photo`}
          alt={`${app.firstName} ${app.lastName}`}
          className="h-40 w-30 self-start rounded-control border border-line bg-surface object-cover"
        />
      </section>
      {app.sheet.sections.map((section, n) => (
        <section key={`${n}-${section.title}`}>
          <h2 className="mb-3 font-display text-[17px] font-semibold text-ink">{section.title}</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3">
            {section.items.map((i, k) => (
              <Item key={`${k}-${i.label}`} item={i} />
            ))}
          </dl>
        </section>
      ))}
    </div>
  );
}
