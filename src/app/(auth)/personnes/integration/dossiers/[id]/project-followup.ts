import type { MsdpLevel } from "./fiche-rights";

type DateLike = Date | string;

/** Suivi MSDP tel que la fiche l'affiche : liste fermée de champs, au niveau « detail ». */
export interface FicheFollowUp {
  id: string;
  status: string;
  assignedConseillerMsdpId: string | null;
  assignedConseillerMsdp: { id: string; name: string | null; email: string | null } | null;
  assignedProfile: { id: string; name: string; userId?: string | null } | null;
  assignedAt: DateLike | null;
  contactedAt: DateLike | null;
  inFormationAt: DateLike | null;
  completedAt: DateLike | null;
  abandonedAt: DateLike | null;
  notes: string | null;
  createdAt: DateLike;
  /** Ouvert au berger par le référent (spec 100). */
  sharedWithBergerAt?: DateLike | null;
}

/**
 * Projection du suivi MSDP selon le niveau de lecture, avant d'atteindre le navigateur : ce que
 * l'écran n'affiche pas à ce niveau n'est pas envoyé. `referent` et `status` gardent les champs
 * obligatoires avec une valeur neutre, jamais la valeur réelle.
 */
export function projectFollowUp(f: FicheFollowUp | null, level: MsdpLevel): FicheFollowUp | null {
  if (!f || level === "none") return null;

  const blank: FicheFollowUp = {
    id: f.id,
    status: "SUBMITTED",
    assignedConseillerMsdpId: null,
    assignedConseillerMsdp: null,
    assignedProfile: null,
    assignedAt: null,
    contactedAt: null,
    inFormationAt: null,
    completedAt: null,
    abandonedAt: null,
    notes: null,
    createdAt: "",
    sharedWithBergerAt: null,
  };
  // Nom du référent ; à défaut de nom sur son compte, son adresse tient lieu de nom.
  const counselor = f.assignedConseillerMsdp;
  const referent = {
    assignedConseillerMsdp: counselor && { id: counselor.id, name: counselor.name ?? counselor.email, email: null },
    assignedProfile: f.assignedProfile && { id: f.assignedProfile.id, name: f.assignedProfile.name },
  };

  switch (level) {
    case "referent":
      return { ...blank, ...referent };
    case "status": {
      // « En attente », « pris en charge », « terminé » ou « arrêté » : l'étape exacte n'est pas dite.
      const precise = f.status === "SUBMITTED" || f.status === "COMPLETED" || f.status === "ABANDONED";
      return { ...blank, status: precise ? f.status : "ASSIGNED" };
    }
    case "steps":
    case "detail": {
      const steps = {
        ...blank,
        ...referent,
        status: f.status,
        assignedAt: f.assignedAt,
        contactedAt: f.contactedAt,
        inFormationAt: f.inFormationAt,
        completedAt: f.completedAt,
        abandonedAt: f.abandonedAt,
        createdAt: f.createdAt,
      };
      if (level === "steps") return steps;
      return {
        ...steps,
        assignedConseillerMsdpId: f.assignedConseillerMsdpId,
        assignedConseillerMsdp: counselor,
        assignedProfile: f.assignedProfile && { ...referent.assignedProfile!, userId: f.assignedProfile.userId },
        notes: f.notes,
        sharedWithBergerAt: f.sharedWithBergerAt,
      };
    }
  }
}
