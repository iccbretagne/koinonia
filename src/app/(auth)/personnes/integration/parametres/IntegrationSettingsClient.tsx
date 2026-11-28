"use client";

import { useState } from "react";
import { Alert, Button, Input, Switch, Textarea, useToast } from "@/components/ui";

interface Settings {
  recontactDelayDays: number;
  missionDelayDays: number;
  privacyNotice: string | null;
  intentionChoiceEnabled: boolean;
}

export default function IntegrationSettingsClient({
  churchId,
  settings,
  defaultNotice,
}: {
  readonly churchId: string;
  readonly settings: Settings;
  /** Texte appliqué tant que l'église n'a pas écrit le sien. */
  readonly defaultNotice: string;
}) {
  const [recontact, setRecontact] = useState(String(settings.recontactDelayDays));
  const [mission, setMission] = useState(String(settings.missionDelayDays));
  const [notice, setNotice] = useState(settings.privacyNotice ?? "");
  const [intentionChoice, setIntentionChoice] = useState(settings.intentionChoiceEnabled);
  const [saving, setSaving] = useState(false);
  const toast = useToast();
  const [error, setError] = useState<string | null>(null);

  async function handleSave() {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch("/api/integration/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          churchId,
          recontactDelayDays: Number(recontact),
          missionDelayDays: Number(mission),
          privacyNotice: notice.trim() || null,
          intentionChoiceEnabled: intentionChoice,
        }),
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

  return (
    <div className="flex flex-col gap-4">
      <Input
        label="Attente de recontact (jours)"
        type="number"
        min={1}
        max={365}
        value={recontact}
        onChange={(e) => setRecontact(e.target.value)}
      />
      <Input
        label="Attente du département mission (jours)"
        type="number"
        min={1}
        max={365}
        value={mission}
        onChange={(e) => setMission(e.target.value)}
      />
      <h2 className="mt-2 font-display text-[17px] font-semibold text-ink">Formulaire public d&apos;accueil</h2>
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
      {error && <Alert tone="danger">{error}</Alert>}
      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? "Enregistrement en cours…" : "Enregistrer les paramètres"}
        </Button>
      </div>
    </div>
  );
}
