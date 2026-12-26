/**
 * Message « Vous êtes en vue pastorale » de l'Accueil (issue #882) : affiché une seule fois par
 * appareil, puis masqué pour de bon dès qu'il est fermé. Le stockage peut être indisponible
 * (navigation privée stricte) : le message reste alors visible, ce qui est sans conséquence.
 */

export const PASTORAL_VIEW_HINT_KEY = "koinonia-pastoral-view-hint-dismissed";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem">;

function storage(): Storage | null {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function isPastoralViewHintDismissed(store: Storage | null = storage()): boolean {
  try {
    return store?.getItem(PASTORAL_VIEW_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

export function dismissPastoralViewHint(store: Storage | null = storage()): void {
  try {
    store?.setItem(PASTORAL_VIEW_HINT_KEY, "1");
  } catch {
    // Stockage indisponible : le message reviendra au prochain affichage.
  }
}
