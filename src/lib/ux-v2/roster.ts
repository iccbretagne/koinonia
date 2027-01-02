/** Groupes de la feuille de planning 2.0 (spec 108), du plus simple à placer au moins probable. */

export type RosterGroupKey = "available" | "ifNeeded" | "notAsked" | "noResponse" | "unavailable";

interface RosterMember {
  readonly availability?: { readonly state: string; readonly overdue: boolean } | null;
}

const ORDER: readonly RosterGroupKey[] = ["available", "ifNeeded", "notAsked", "noResponse", "unavailable"];

export function rosterGroupOf(member: RosterMember): RosterGroupKey {
  switch (member.availability?.state) {
    case "AVAILABLE":
      return "available";
    case "IF_NEEDED":
      return "ifNeeded";
    case "UNAVAILABLE":
      return "unavailable";
    case "NO_RESPONSE":
      return "noResponse";
    default:
      return "notAsked";
  }
}

/** Groupes non vides, dans l'ordre ; l'ordre reçu est gardé à l'intérieur d'un groupe. */
export function groupRoster<T extends RosterMember>(members: readonly T[]): { key: RosterGroupKey; members: T[] }[] {
  return ORDER.map((key) => ({ key, members: members.filter((m) => rosterGroupOf(m) === key) })).filter((g) => g.members.length > 0);
}
