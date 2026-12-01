import { boundedAnswer, type DataAnswerItem } from "@/core/assistant";
import { prisma } from "@/lib/prisma";
import { paths } from "@/lib/paths";
import { REFUSED, formatDay, hasPredicate, monthRange, paramsSchema, type DataQuestion } from "./common";

/**
 * Événements médias photos (spec 095) : même droit que l'écran « Photos » (prédicat
 * `mediaPhotosViewer`, calculé côté serveur par `canMediaView` dans `_viewer.ts`), dans l'église de la connexion. Nom, date, identifiant (pour les actions de
 * l'assistant), événement du calendrier lié et photos par état. Jamais une photo ni un fichier.
 */

const STATUS_LABEL: Record<string, string> = {
  PENDING: "en attente",
  PREVALIDATED: "pré-validées",
  APPROVED: "validées",
  PREREJECTED: "écartées",
  REJECTED: "refusées",
};
const STATUS_ORDER = ["PENDING", "PREVALIDATED", "APPROVED", "PREREJECTED", "REJECTED"];

export const MEDIA_QUESTIONS: DataQuestion[] = [
  {
    key: "media.events",
    description:
      "Événements médias photos de l'église (du plus récent au plus ancien ; paramètre month AAAA-MM pour un mois) : nom, date, identifiant (mediaEventId), événement du calendrier lié et nombre de photos par état (en attente, validées…) et nombre de photos exportables (validées, spec 096). Aucune photo ni fichier.",
    params: paramsSchema,
    async run({ churchId, viewer, params }) {
      if (!hasPredicate(viewer, "mediaPhotosViewer")) return REFUSED;
      const range = params.month ? monthRange(params.month) : null;
      const events = await prisma.mediaEvent.findMany({
        where: { churchId, ...(range ? { date: { gte: range.from, lt: range.to } } : {}) },
        orderBy: [{ date: "desc" }, { createdAt: "desc" }],
        select: { id: true, name: true, date: true, planningEvent: { select: { title: true, date: true } } },
      });
      const counts = events.length
        ? await prisma.mediaPhoto.groupBy({
            by: ["mediaEventId", "status"],
            where: { mediaEventId: { in: events.map((e) => e.id) } },
            _count: { _all: true },
          })
        : [];
      const items: DataAnswerItem[] = events.map((e) => {
        const byStatus = new Map(counts.filter((c) => c.mediaEventId === e.id).map((c) => [c.status as string, c._count._all]));
        const total = [...byStatus.values()].reduce((a, b) => a + b, 0);
        const photos = total
          ? `${total} photo(s) : ${STATUS_ORDER.filter((s) => byStatus.get(s)).map((s) => `${byStatus.get(s)} ${STATUS_LABEL[s]}`).join(", ")}`
          : "aucune photo";
        return {
          label: `${e.name} · ${formatDay(e.date)}`,
          detail: [
            `mediaEventId ${e.id}`,
            e.planningEvent ? `lié à « ${e.planningEvent.title} » du ${formatDay(e.planningEvent.date)}` : "sans événement du calendrier",
            photos,
            `exportables : ${byStatus.get("APPROVED") ?? 0}`,
          ].join(" · "),
          href: paths.media.event(e.id),
        };
      });
      return boundedAnswer({
        title: params.month ? "Événements médias du mois" : "Événements médias",
        href: paths.media.events(),
        hrefLabel: "Photos",
        items,
        empty: "Aucun événement médias.",
      });
    },
  },
];
