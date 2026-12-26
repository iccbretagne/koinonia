"use client";

import { useEffect, useId, useState } from "react";
import { useDismissable } from "@/components/use-dismissable";
import { ArrowLeftRight, HeartHandshake } from "lucide-react";
import type { ServerAction } from "@/components/AccountActions";
import { buttonClasses } from "@/components/ui/button-classes";
import Alert from "@/components/ui/Alert";
import BottomSheet from "@/components/ui/BottomSheet";
import { dismissPastoralViewHint, isPastoralViewHintDismissed } from "@/lib/pastoral-view-hint";

interface PastoralViewProps {
  /** Profil pastoral + rôle classique dans l'église courante : la vue classique existe. */
  readonly hasBothRoles: boolean;
  readonly switchViewAction?: ServerAction;
}

/**
 * Explication de la vue pastorale (issue #882) : ce qu'elle masque, que les droits ne changent
 * pas et, si le compte a aussi un rôle classique, le passage en vue classique en un geste.
 */
export function PastoralViewPanel({ hasBothRoles, switchViewAction }: PastoralViewProps) {
  const canSwitch = hasBothRoles && !!switchViewAction;
  return (
    <div className="flex flex-col gap-3 p-3">
      <p className="font-display text-[15px] font-semibold leading-[22px] text-ink">Vous êtes en vue pastorale</p>
      <p className="text-[15px] leading-[22px] text-ink-muted">
        Cette vue est faite pour le suivi pastoral. Certains écrans de gestion n&apos;apparaissent pas dans le menu :
        trésorerie, page de dons, grille des départements, billetterie…
      </p>
      {canSwitch ? (
        <>
          <p className="text-[15px] leading-[22px] text-ink-muted">
            Vos droits ne changent pas : ces écrans sont dans la vue classique.
          </p>
          <form action={switchViewAction}>
            <button type="submit" className={`${buttonClasses("primary")} w-full`}>
              <ArrowLeftRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
              Passer en vue classique
            </button>
          </form>
        </>
      ) : (
        <p className="text-[15px] leading-[22px] text-ink-muted">
          Votre compte n&apos;a pas d&apos;autre rôle dans cette église : c&apos;est votre seule vue.
        </p>
      )}
    </div>
  );
}

/**
 * Pastille « Vue pastorale » de la barre du haut (issue #882), sur ordinateur et tablette : rendue
 * seulement en vue pastorale, pour que la personne sache toujours dans quelle vue elle se trouve.
 * Un appui ouvre l'explication. Sur téléphone, c'est le bandeau `PastoralViewStrip` qui la remplace.
 */
export default function PastoralViewBadge(props: PastoralViewProps) {
  const { open, setOpen, rootRef } = useDismissable({ closeOnNavigate: true });
  const panelId = useId();

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label="Vue pastorale : en savoir plus"
        title="Vue pastorale"
        className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-control px-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <span className="inline-flex h-7 items-center gap-1.5 rounded-chip bg-info-soft px-2.5 text-[13px] font-semibold text-info">
          <HeartHandshake aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
          <span className="whitespace-nowrap">Vue pastorale</span>
        </span>
      </button>
      {open && (
        <section
          id={panelId}
          aria-label="Vue pastorale"
          className="absolute right-0 top-full z-overlay mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-card border border-line bg-surface shadow-float"
        >
          <PastoralViewPanel {...props} />
        </section>
      )}
    </div>
  );
}

/**
 * Bandeau « Vue pastorale » sous la barre du haut, sur téléphone seulement (retour de recette de
 * l'issue #882 : l'icône seule ne se lisait pas comme un bouton et la fenêtre débordait). Le texte
 * ouvre l'explication dans une feuille du bas ; « Vue classique » change de vue en un geste. Fixé
 * sous la barre du haut (`--k-sticky-base`) ; `AuthLayoutShell` décale `--k-sticky-top` de sa
 * hauteur (2,5rem) sur téléphone pour que les onglets d'espace se calent dessous.
 */
export function PastoralViewStrip(props: PastoralViewProps) {
  const [open, setOpen] = useState(false);
  const canSwitch = props.hasBothRoles && !!props.switchViewAction;

  return (
    <div className="sticky top-[var(--k-sticky-base,56px)] z-sticky flex h-10 items-center gap-2 border-b border-line bg-info-soft px-2 text-info md:hidden print:hidden">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className="flex h-10 min-w-0 flex-1 cursor-pointer items-center gap-2 rounded-control px-1 text-left text-[13px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
      >
        <HeartHandshake aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
        <span className="truncate">Vue pastorale</span>
        <span className="shrink-0 font-normal underline underline-offset-2">En savoir plus</span>
      </button>
      {canSwitch && (
        <form action={props.switchViewAction} className="shrink-0">
          <button type="submit" className={buttonClasses("secondary", "sm")}>
            <ArrowLeftRight aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
            Vue classique
          </button>
        </form>
      )}
      <BottomSheet open={open} onClose={() => setOpen(false)} aria-label="Vue pastorale">
        <PastoralViewPanel {...props} />
      </BottomSheet>
    </div>
  );
}

/**
 * Message de l'Accueil (issue #882), pour un compte qui a les deux vues : rappelle une fois, sur
 * cet appareil, que les écrans de gestion sont dans la vue classique. Lu après le montage (pas de
 * `localStorage` au rendu serveur, donc aucun écart d'hydratation).
 */
export function PastoralViewHint({ switchViewAction }: { readonly switchViewAction: ServerAction }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- lecture d'une source externe (localStorage) après le montage
    setVisible(!isPastoralViewHintDismissed());
  }, []);
  if (!visible) return null;

  return (
    <Alert
      tone="info"
      icon={HeartHandshake}
      title="Vous êtes en vue pastorale."
      className="mb-4"
      action={
        <>
          <form action={switchViewAction}>
            <button type="submit" className={buttonClasses("secondary", "sm")}>
              Passer en vue classique
            </button>
          </form>
          <button
            type="button"
            className={buttonClasses("ghost", "sm")}
            onClick={() => {
              dismissPastoralViewHint();
              setVisible(false);
            }}
          >
            J&apos;ai compris
          </button>
        </>
      }
    >
      Vos écrans de gestion (trésorerie, page de dons…) restent accessibles en vue classique. Le repère « Vue
      pastorale » en haut de l&apos;écran permet de changer de vue à tout moment.
    </Alert>
  );
}
