/**
 * Côté navigateur, église dont l'espace Finances montre les comptes (spec 107). Chaque écriture
 * l'annonce au serveur, qui refuse (412) si le pilotage a changé dans un autre onglet.
 */
const CHANNEL = "koinonia-finance-church";
let displayed: string | null = null;
/** Cet onglet vient de choisir : il navigue lui-même, et ne doit pas réagir à sa propre annonce. */
let announcing = false;

export function setDisplayedFinanceChurch(churchId: string | null) {
  displayed = churchId;
}

/** En-tête à joindre aux écritures qui ne désignent pas d'objet (`x-finance-church`). */
export function financeHeaders(): Record<string, string> {
  return displayed ? { "x-finance-church": displayed } : {};
}

/** Prévient les autres onglets ; l'appelant recharge ensuite sa propre page. */
export function announceFinanceChurch(churchId: string) {
  if (typeof BroadcastChannel === "undefined") return;
  announcing = true;
  const channel = new BroadcastChannel(CHANNEL);
  channel.postMessage(churchId);
  channel.close();
}

export function onFinanceChurchChange(listener: (churchId: string) => void): () => void {
  if (typeof BroadcastChannel === "undefined") return () => {};
  const channel = new BroadcastChannel(CHANNEL);
  channel.onmessage = (e: MessageEvent<string>) => {
    if (!announcing) listener(e.data);
  };
  return () => channel.close();
}

/** Change les comptes affichés ; lève avec le message du serveur en cas de refus. */
export async function switchFinanceChurch(churchId: string | null): Promise<void> {
  const res = await fetch("/api/finance-delegations/context", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ churchId }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? "Changement impossible. Réessayez.");
  announceFinanceChurch(body.churchId);
}
