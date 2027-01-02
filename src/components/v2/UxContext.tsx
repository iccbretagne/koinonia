"use client";

import { createContext, useContext } from "react";

interface UxState {
  /** Interface 2.0 active pour ce navigateur (spec 108). */
  readonly v2: boolean;
  /** Ouvre la recherche « Que voulez-vous faire ? » de la coquille. */
  readonly openSearch: () => void;
}

const UxContext = createContext<UxState>({ v2: false, openSearch: () => {} });

export const UxProvider = UxContext.Provider;

export function useUx(): UxState {
  return useContext(UxContext);
}
