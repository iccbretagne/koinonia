"use client";

import { useState } from "react";
import { Alert, Button, Input, Switch, Textarea, useToast } from "@/components/ui";

export interface IntegrationSettingsValues {
  recontactDelayDays: number;
  missionDelayDays: number;
  privacyNotice: string | null;
  intentionChoiceEnabled: boolean;
}

/**
 * Enregistrement d'un onglet. La route exige les deux délais ; les champs du formulaire
 * d'accueil absents restent inchangés. Chaque onglet n'envoie que ce qu'il affiche, plus les
 * délais enregistrés (relus par la page à chaque changement d'onglet).
 */
function useSave(churchId: string) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  async function save(body: Record<string, unknown>) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/integration/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ churchId, ...body }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Erreur lors de l'enregistrement");
      toast.success("Paramètres enregistrés");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Erreur lors de l'enregistrement");
    } finally {
      setSaving(false);
    }
  }
  return { save, saving, error };
}

function SaveBar({ saving, error, onSave }: { readonly saving: boolean; readonly error: string | null; readonly onSave: () => void }) {
  return (
    <>
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex justify-end">
        <Button onClick={onSave} disabled={saving} className="w-full sm:w-auto">
          {saving ? "Enregistrement en cours…" : "Enregistrer"}
        </Button>
      </div>
    </>
  );
}

/** Onglet « Relances » : délais après lesquels une demande en attente est signalée. */
export function DelaysSettings({ churchId, settings }: { readonly churchId: string; readonly settings: IntegrationSettingsValues }) {
  const [recontact, setRecontact] = useState(String(settings.recontactDelayDays));
  const [mission, setMission] = useState(String(settings.missionDelayDays));
  const { save, saving, error } = useSave(churchId);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">
        Une demande mise en attente est signalée « À relancer » à l&apos;équipe une fois ce délai écoulé, compté depuis la
        mise en attente ou la dernière relance.
      </p>
      <Input
        label="Attente de recontact (jours)"
        hint="Demande en attente d'un nouveau contact avec la personne."
        type="number"
        inputMode="numeric"
        min={1}
        max={365}
        value={recontact}
        onChange={(e) => setRecontact(e.target.value)}
      />
      <Input
        label="Attente du département mission (jours)"
        hint="Demande en attente d'une réponse du département mission."
        type="number"
        inputMode="numeric"
        min={1}
        max={365}
        value={mission}
        onChange={(e) => setMission(e.target.value)}
      />
      <SaveBar
        saving={saving}
        error={error}
        onSave={() => save({ recontactDelayDays: Number(recontact), missionDelayDays: Number(mission) })}
      />
    </div>
  );
}

/** Onglet « Formulaire d'accueil » : ce que voit la personne sur `/rejoindre/<église>`. */
export function PublicFormSettings({
  churchId,
  settings,
  defaultNotice,
}: {
  readonly churchId: string;
  readonly settings: IntegrationSettingsValues;
  /** Texte appliqué tant que l'église n'a pas écrit le sien. */
  readonly defaultNotice: string;
}) {
  const [notice, setNotice] = useState(settings.privacyNotice ?? "");
  const [intentionChoice, setIntentionChoice] = useState(settings.intentionChoiceEnabled);
  const { save, saving, error } = useSave(churchId);

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-ink-muted">Ce que voit la personne qui remplit le formulaire public de prise de contact.</p>
      <Switch
        checked={intentionChoice}
        onChange={setIntentionChoice}
        label="Proposer le choix de l'intention"
        description="Découvrir l'église, être accompagné·e ou rejoindre une Famille. Pour les deux premières, le formulaire ne demande pas d'adresse et aucune famille n'est suggérée. Appliqué à l'enregistrement."
      />
      <Textarea
        label="Information sur les données"
        rows={10}
        maxLength={4000}
        value={notice}
        onChange={(e) => setNotice(e.target.value)}
        placeholder={defaultNotice}
        hint="Texte simple affiché avant la case de consentement (aucune mise en forme ni lien cliquable). Laissé vide, le texte par défaut s'applique : conservation 24 mois sans activité, mention du service d'adresses et de la vérification anti-robots. Le texte par défaut ne publie aucune adresse email : ajoutez un contact (adresse, téléphone) dans votre propre texte si vous le souhaitez."
      />
      <SaveBar
        saving={saving}
        error={error}
        onSave={() =>
          save({
            recontactDelayDays: settings.recontactDelayDays,
            missionDelayDays: settings.missionDelayDays,
            privacyNotice: notice.trim() || null,
            intentionChoiceEnabled: intentionChoice,
          })
        }
      />
    </div>
  );
}
