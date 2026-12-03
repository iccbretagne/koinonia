"use client";

import { useCallback, useSyncExternalStore } from "react";

/**
 * Mode d'affichage mémorisé par appareil (spec 097, lot 8a) : Mosaïque/Liste de la vitrine,
 * Tableau/Couvertures du catalogue. Préférence de confort, jamais une donnée partagée ; la
 * valeur par défaut vaut au rendu serveur et en navigation privée.
 */
const EVENT = "koinonia-bookshop-view-change";

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useStoredView<T extends string>(key: string, values: readonly T[], fallback: T): [T, (v: T) => void] {
  const read = () => {
    try {
      const v = localStorage.getItem(key) as T | null;
      return v && values.includes(v) ? v : fallback;
    } catch {
      return fallback;
    }
  };
  const view = useSyncExternalStore(subscribe, read, () => fallback);
  const set = useCallback(
    (v: T) => {
      try {
        localStorage.setItem(key, v);
      } catch {
        // Stockage indisponible : le choix ne vaut que pour cette page.
      }
      window.dispatchEvent(new Event(EVENT));
    },
    [key]
  );
  return [view, set];
}
