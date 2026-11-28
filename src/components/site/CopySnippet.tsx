"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

/** Message prêt à copier (bloc « snippet » du guide). Rien n'est envoyé ni enregistré. */
export default function CopySnippet({ title, text }: { readonly title: string; readonly text: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const copy = () =>
    Promise.resolve(navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("presse-papiers indisponible"))).then(
      () => setState("copied"),
      () => setState("failed")
    );
  return (
    <figure className="space-y-2 rounded-lg border border-current p-4">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 font-semibold">
        {title}
        <button type="button" onClick={copy} className="inline-flex min-h-11 items-center gap-2 rounded-full border border-current px-4 text-sm font-semibold">
          {state === "copied" ? <Check className="size-4" aria-hidden="true" /> : <Copy className="size-4" aria-hidden="true" />}
          {state === "copied" ? "Copié" : "Copier"}
        </button>
      </figcaption>
      <p className="whitespace-pre-line break-words">{text}</p>
      <p role="status" className="text-sm">{state === "failed" ? "Copie impossible : sélectionnez le texte." : ""}</p>
    </figure>
  );
}
