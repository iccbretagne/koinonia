"use client";

import { useState } from "react";
import { Alert, CheckboxGroup, StatusChip, useToast } from "@/components/ui";
import { DEPT_FN_LABEL, isAdminOnlyFunction, type DeptFunction } from "@/lib/department-functions";

interface Department {
  id: string;
  name: string;
  ministryName: string;
  function: string | null;
}

interface Props {
  readonly departments: Department[];
  /** `access:admins` : fonctions qui ouvrent des dossiers de personnes ou de l'argent. */
  readonly canSetSensitive: boolean;
}

const FUNCTIONS = [
  {
    key: "SECRETARIAT" as const,
    label: "Secrétariat",
    description: "Traite les demandes de diffusion interne lors des événements.",
    icon: "📋",
  },
  {
    key: "COMMUNICATION" as const,
    label: "Communication",
    description: "Publie les annonces sur les réseaux sociaux.",
    icon: "📣",
  },
  {
    key: "PRODUCTION_MEDIA" as const,
    label: "Production Média",
    description: "Crée les visuels pour toutes les demandes et traite les demandes de visuels.",
    icon: "🎨",
  },
  {
    key: "PHOTOS" as const,
    label: "Photos",
    description: "Dépose, valide et partage les photos d'événements. Si aucun département ne porte cette fonction, Production Média en garde la gestion (spec 049).",
    icon: "📸",
  },
  {
    key: "PROTOCOLE" as const,
    label: "Protocole",
    description: "Gère l'agenda pastoral et planifie les rendez-vous.",
    icon: "📅",
  },
  {
    key: "INTEGRATION" as const,
    label: "Intégration",
    description: "Traite les demandes d'intégration dans les familles d'impact.",
    icon: "🤝",
  },
  {
    key: "MSDP" as const,
    label: "Soins Pastoraux (MSDP)",
    description: "Assure le suivi des nouveaux convertis (appel au salut). Les membres sont proposés comme conseillers dans le workflow MSDP.",
    icon: "🕊️",
  },
  {
    key: "CAPTATION_AUDIO" as const,
    label: "Captation Audio",
    description: "Enregistre et dépose les cultes ; ses membres accèdent à l'espace Audio (spec 021).",
    icon: "🎙️",
  },
  {
    key: "MODERATION" as const,
    label: "Modération",
    description: "Anime le culte ; ses membres STAR accèdent à la trame des annonces.",
    icon: "🎤",
  },
  {
    key: "NAVETTE" as const,
    label: "Navette",
    description: "Suit le budget de la navette : ses membres déclarent les dépenses avec justificatif et demandent le remboursement de leurs avances (spec 073).",
    icon: "🚐",
  },
  {
    key: "SECURITE" as const,
    label: "Sécurité",
    description: "Ses responsables désignent les personnes d'ouverture et de fermeture des cultes.",
    icon: "🔐",
  },
  {
    key: "VIE_DES_STAR" as const,
    label: "Vie des STAR (PVS)",
    description: "Reçoit et étudie les candidatures au service, puis affecte les candidats aux départements (spec 077).",
    icon: "🙋",
  },
  {
    key: "LIBRAIRIE" as const,
    label: "Librairie",
    description: "Tient la librairie : ses membres vendent et réceptionnent, ses responsables et adjoints la gèrent (spec 097). Y ajouter quelqu'un lui donne accès à la caisse.",
    icon: "📚",
  },
  {
    key: "FORMATION" as const,
    label: "Pôle formation",
    description: "Coche les formations suivies (PCNC 001, 101, 201, RTT) sur le parcours des nouveaux (spec 100).",
    icon: "🎓",
  },
];

type FnKey = (typeof FUNCTIONS)[number]["key"];

async function patchDept(id: string, fn: string | null) {
  const res = await fetch(`/api/departments/${id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ function: fn }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Erreur");
  }
}

export default function DeptFunctionsClient({ departments, canSetSensitive }: Props) {
  const [depts, setDepts] = useState(departments);
  const [saving, setSaving] = useState<string | null>(null);
  const toast = useToast();

  function getAssigned(fn: FnKey) {
    return depts.filter((d) => d.function === fn).map((d) => d.id);
  }

  async function handleChange(fn: FnKey, newSelection: string[]) {
    setSaving(fn);
    const prevSelection = getAssigned(fn);
    const toAssign = newSelection.filter((id) => !prevSelection.includes(id));
    const toUnassign = prevSelection.filter((id) => !newSelection.includes(id));

    try {
      await Promise.all([
        ...toAssign.map((id) => patchDept(id, fn)),
        ...toUnassign.map((id) => patchDept(id, null)),
      ]);

      setDepts((prev) =>
        prev.map((d) => {
          if (toAssign.includes(d.id)) return { ...d, function: fn };
          if (toUnassign.includes(d.id)) return { ...d, function: null };
          return d;
        })
      );
    } catch (e) {
      toast.error((e as Error).message || "Erreur lors de la mise à jour");
    } finally {
      setSaving(null);
    }
  }

  return (
    <div>
      <div>
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {FUNCTIONS.map((fn) => {
            const assigned = getAssigned(fn.key);
            const isSaving = saving === fn.key;
            const locked = !canSetSensitive && isAdminOnlyFunction(fn.key);
            const assignedNames = depts
              .filter((d) => assigned.includes(d.id))
              .map((d) => d.name)
              .sort((a, b) => a.localeCompare(b));

            return (
              <div key={fn.key}>
                <div className="mb-1 flex items-center gap-2">
                  <span aria-hidden="true" className="text-xl">{fn.icon}</span>
                  <h3 className="font-display text-[17px] font-semibold leading-6 text-ink">{fn.label}</h3>
                </div>
                <p className="mb-4 text-[13px] leading-[18px] text-ink-muted">{fn.description}</p>
                {locked && (
                  <p className="mb-3 text-[13px] leading-[18px] text-ink-muted">Réglée par un Admin de l&apos;église.</p>
                )}

                <CheckboxGroup
                  label="Départements assignés"
                  selected={assigned}
                  onChange={(selection) => handleChange(fn.key, selection)}
                  options={depts.map((d) => {
                    const carriesOtherFunction = d.function !== null && d.function !== fn.key;
                    return {
                      value: d.id,
                      label: (
                        <span className="block">
                          <span className="block font-semibold text-ink">
                            {d.name}
                          </span>
                          <span className="block text-[13px] text-ink-muted">
                            {d.ministryName}
                          </span>
                          {carriesOtherFunction && (
                            <StatusChip tone="warning" className="mt-0.5">
                              Déjà {DEPT_FN_LABEL[d.function as DeptFunction] ?? d.function}
                            </StatusChip>
                          )}
                        </span>
                      ),
                      disabled: locked || isSaving || carriesOtherFunction,
                    };
                  })}
                />

                {assignedNames.length > 0 ? (
                  <p className="mt-2 text-[13px] font-semibold text-ink">
                    Assigné à : {assignedNames.join(", ")}
                  </p>
                ) : (
                  <Alert tone="warning" className="mt-2">
                    Aucun département configuré — les demandes ne seront pas assignées automatiquement.
                  </Alert>
                )}

                {isSaving && (
                  <p role="status" className="mt-1 text-[13px] text-ink-muted">Enregistrement…</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
