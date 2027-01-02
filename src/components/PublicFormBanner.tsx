"use client";

import { useState, useEffect } from "react";
import { Check, Copy, ExternalLink, Link2 } from "lucide-react";
import Button from "@/components/ui/Button";
import { buttonClasses, iconButtonClasses } from "@/components/ui/button-classes";
import IconButton from "@/components/ui/IconButton";
import { useUx } from "@/components/v2/UxContext";

/**
 * Bandeau de lien public à copier — partagé entre plusieurs formulaires publics sans session
 * (ex. `/rejoindre/[slug]` sur `/integration/requests`, `/agenda-public/[slug]` sur `/care`) :
 * même composant, `path` et `label` propres à chaque appelant.
 */
export default function PublicFormBanner({
  path,
  label,
}: {
  /** Chemin absolu du formulaire public, sans origine (ex. `/rejoindre/icc-rennes`). */
  readonly path: string;
  readonly label: string;
}) {
  const { v2 } = useUx();
  const [copied, setCopied] = useState(false);
  const [origin, setOrigin] = useState("");
  // `window` n'existe pas au rendu serveur : l'origine ne peut etre connue qu'apres montage,
  // sinon l'hydratation diverge.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
  }, []);
  const url = `${origin}${path}`;

  function copy() {
    navigator.clipboard.writeText(url).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }).catch(() => undefined);
  }

  // Interface 2.0 : une ligne, pour que la liste des personnes reste en haut du téléphone.
  if (v2) {
    return (
      <div className="flex items-center gap-1 rounded-card border border-line bg-surface py-1 pl-4 pr-1">
        <p className="min-w-0 flex-1 text-[15px] leading-5 text-ink" aria-live="polite">
          {copied ? "Lien copié" : label}
        </p>
        <IconButton icon={copied ? Check : Copy} aria-label="Copier le lien" title="Copier le lien" onClick={copy} />
        <a href={url} target="_blank" rel="noopener noreferrer" aria-label="Ouvrir le formulaire (nouvel onglet)" title="Ouvrir le formulaire" className={iconButtonClasses()}>
          <ExternalLink aria-hidden="true" className="size-5" strokeWidth={1.75} />
        </a>
      </div>
    );
  }

  return (
    <div className="flex flex-wrap items-center gap-3 rounded-card bg-brand-soft px-4 py-3">
      <Link2 aria-hidden="true" className="size-5 shrink-0 text-brand-text" strokeWidth={1.75} />
      <div className="min-w-0 flex-1">
        <p className="mb-0.5 text-[13px] font-semibold leading-[18px] text-brand-text">{label}</p>
        <p className="truncate text-[13px] leading-[18px] text-ink-muted">{url}</p>
      </div>
      <a href={url} target="_blank" rel="noopener noreferrer" className={`${buttonClasses("ghost", "sm")} shrink-0`}>
        <ExternalLink aria-hidden="true" className="size-4" strokeWidth={1.75} />
        Ouvrir le formulaire
      </a>
      <Button variant="secondary" size="sm" onClick={copy} className="shrink-0" aria-live="polite">
        {copied ? (
          <>
            <Check aria-hidden="true" className="size-4" strokeWidth={2} />
            Lien copié
          </>
        ) : (
          <>
            <Copy aria-hidden="true" className="size-4" strokeWidth={1.75} />
            Copier le lien
          </>
        )}
      </Button>
    </div>
  );
}
