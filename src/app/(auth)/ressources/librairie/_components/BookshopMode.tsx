"use client";

import { createContext, useContext, type ReactNode } from "react";

/**
 * Mode reprise (spec 097, lots 2 et 8a) partagé par les écrans de la librairie : pendant la
 * reprise depuis eLib, aucun geste d'écriture n'est proposé. Le serveur le refuse de toute
 * façon (409) ; l'écran évite seulement d'y conduire.
 */
const WritableContext = createContext(true);

export function BookshopModeProvider({ writable, children }: { readonly writable: boolean; readonly children: ReactNode }) {
  return <WritableContext.Provider value={writable}>{children}</WritableContext.Provider>;
}

export function useBookshopWritable() {
  return useContext(WritableContext);
}

/** Action d'écriture : rendue telle quelle, ou remplacée par « Indisponible pendant la reprise ». */
export function WriteGate({ children, quiet = false }: { readonly children: ReactNode; readonly quiet?: boolean }) {
  if (useBookshopWritable()) return <>{children}</>;
  return quiet ? null : <span className="text-sm text-ink-muted">Indisponible pendant la reprise</span>;
}
