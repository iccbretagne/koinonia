"use client";

import { useState } from "react";
import { Button, EmptyState, useToast } from "@/components/ui";
import { switchFinanceChurch } from "@/lib/finance-church-client";

/** Écran qui ne se délègue pas (page de dons, nouvelle demande) pendant qu'on tient d'autres comptes. */
export default function SteeringNotice({ title, churchName }: { readonly title: string; readonly churchName: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);

  async function back() {
    setBusy(true);
    try {
      await switchFinanceChurch(null);
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Changement impossible. Réessayez.");
      setBusy(false);
    }
  }

  return (
    <EmptyState
      title={title}
      description={`Cet écran reste à ${churchName}. Revenez aux comptes de votre église pour utiliser le vôtre.`}
      action={
        <Button onClick={() => void back()} disabled={busy}>
          {busy ? "Retour…" : "Revenir à mes comptes"}
        </Button>
      }
    />
  );
}
