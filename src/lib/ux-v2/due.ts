/** Échéances en clair et courtes (spec 108) : une ligne au téléphone, à l'heure de Paris. */

const TZ = "Europe/Paris";
const day = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const time = new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** « avant sam. 16 janv. à 12h », « date limite passée », ou vide sans échéance. */
export function deadlineText(deadline: Date | null, now: Date): string {
  if (!deadline) return "";
  if (deadline < now) return "date limite passée";
  return `avant ${day.format(deadline)} à ${time.format(deadline).replace(":", "h").replace(/h00$/, "h")}`;
}
