"use client";

import { useEffect, useId, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { ArrowLeftRight, HeartHandshake } from "lucide-react";
import type { ServerAction } from "@/components/AccountActions";
import { buttonClasses } from "@/components/ui/button-classes";
import Alert from "@/components/ui/Alert";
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
 * Pastille « Vue pastorale » de la barre du haut (issue #882) : rendue seulement en vue
 * pastorale, pour que la personne sache toujours dans quelle vue elle se trouve. Un appui ouvre
 * l'explication. Compacte (icône seule) sous 640px.
 */
export default function PastoralViewBadge(props: PastoralViewProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelId = useId();
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (pathname !== lastPath) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    function onPointer(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false);
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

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
        <span className="inline-flex h-7 items-center gap-1.5 rounded-chip bg-info-soft px-2 text-[13px] font-semibold text-info sm:px-2.5">
          <HeartHandshake aria-hidden="true" className="size-4 shrink-0" strokeWidth={1.75} />
          <span className="hidden whitespace-nowrap sm:inline">Vue pastorale</span>
        </span>
      </button>
      {open && (
        <div
          id={panelId}
          role="region"
          aria-label="Vue pastorale"
          className="absolute right-0 top-full z-overlay mt-2 w-80 max-w-[calc(100vw-1rem)] rounded-card border border-line bg-surface shadow-float"
        >
          <PastoralViewPanel {...props} />
        </div>
      )}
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
      Vos écrans de gestion (trésorerie, page de dons…) restent accessibles en vue classique. La pastille « Vue
      pastorale » en haut de l&apos;écran permet de changer de vue à tout moment.
    </Alert>
  );
}
