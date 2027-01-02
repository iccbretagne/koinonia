/**
 * Point d'accès neutre au pilotage financier délégué (spec 107, ADR-0040).
 *
 * Les modules financiers (`accounting`, `treasury`, `shuttle`) n'importent pas
 * `finance-delegation` : ils posent ici la question « cette personne a-t-elle un droit délégué
 * dans cette église ? ». Module désactivé ou lecture en échec : la réponse est **non**, et chaque
 * église fonctionne comme avant.
 *
 * ADR-0010 : `requireChurchPermission` n'est pas élargi. Hors des écrans financiers, l'église
 * pilotée n'existe pas pour la personne (ni sélecteur d'église, ni autre permission).
 */
import type { Session } from "next-auth";
import type { SteeredChurch } from "@/modules/finance-delegation";
import { ApiError } from "@/lib/errors";
import { logger } from "@/lib/logger";

/** Contexte d'affichage de l'espace Finances ; ne confère aucun droit, comme `current-church`. */
export const FINANCE_CHURCH_COOKIE = "koinonia-finance-church";
/** Église affichée par l'écran qui écrit, comparée à celle que le serveur retient. */
export const FINANCE_CHURCH_HEADER = "x-finance-church";

const NONE: ReadonlySet<string> = new Set();

async function delegation() {
  const { registry } = await import("@/lib/registry");
  return registry.has("finance-delegation") ? import("@/modules/finance-delegation") : null;
}

/** En cas d'échec de lecture : aucun droit délégué, jamais l'inverse. */
async function failClosed<T>(fallback: T, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    logger.error({ err: error instanceof Error ? error.message : "unknown" }, "Finance delegation lookup failed");
    return fallback;
  }
}

/** Églises dont la personne tient les comptes, toutes ou au titre de `delegateChurchId`. */
export async function steeredChurches(session: Session, delegateChurchId?: string): Promise<SteeredChurch[]> {
  return failClosed<SteeredChurch[]>([], async () => {
    const all = (await (await delegation())?.listSteeredChurches(session)) ?? [];
    return delegateChurchId ? all.filter((s) => s.delegateChurchId === delegateChurchId) : all;
  });
}

/** Droits délégués (`treasury.write`…) de la personne dans `churchId` ; vide sans délégation. */
export async function delegatedCapabilities(session: Session, churchId: string): Promise<ReadonlySet<string>> {
  return failClosed<ReadonlySet<string>>(NONE, async () => {
    const found = await (await delegation())?.listSteeredChurches(session, churchId);
    return found?.length ? new Set(found.flatMap((s) => [...s.capabilities])) : NONE;
  });
}

/** Comptes d'une autre église à prévenir comme la compta de `churchId`. */
export async function delegatedRecipients(churchId: string, capability: string): Promise<string[]> {
  return failClosed<string[]>([], async () => (await (await delegation())?.delegateUserIds(churchId, capability)) ?? []);
}

/** Délégation au titre de laquelle un geste a été fait, pour le journal. */
export async function financeAuditOrigin(userId: string, churchId: string) {
  return failClosed(null, async () => (await (await delegation())?.delegationOrigin(userId, churchId)) ?? null);
}

export interface FinanceContext {
  /** Église dont l'espace Finances montre les comptes. */
  churchId: string | undefined;
  /** Présent quand ce n'est pas l'église courante : comptes tenus par délégation. */
  steering: SteeredChurch | null;
}

/**
 * Église de l'espace Finances : celle choisie dans « Vous tenez les comptes de… » si la délégation
 * est encore valable **au titre de l'église courante**, sinon l'église courante. Changer d'église
 * dans l'application fait donc quitter le pilotage.
 */
export async function getFinanceContext(session: Session): Promise<FinanceContext> {
  const { getCurrentChurchId } = await import("@/lib/auth");
  const current = await getCurrentChurchId(session);
  if (!current) return { churchId: undefined, steering: null };
  const { cookies } = await import("next/headers");
  const chosen = (await cookies()).get(FINANCE_CHURCH_COOKIE)?.value;
  if (!chosen || chosen === current) return { churchId: current, steering: null };
  const steering = (await steeredChurches(session, current)).find((s) => s.churchId === chosen) ?? null;
  return { churchId: steering?.churchId ?? current, steering };
}

/**
 * Église d'une route financière qui agit sur « les comptes affichés ». Refuse (412) si l'écran
 * d'où part la demande montrait une autre église : un onglet resté ouvert ne doit jamais écrire
 * dans les comptes d'une autre église.
 */
export async function requireFinanceChurchId(session: Session): Promise<string> {
  const { churchId } = await getFinanceContext(session);
  if (!churchId) throw new ApiError(400, "Aucune église sélectionnée");
  const { headers } = await import("next/headers");
  const displayed = (await headers()).get(FINANCE_CHURCH_HEADER);
  if (displayed && displayed !== churchId) {
    throw new ApiError(412, "Cet écran montre les comptes d'une autre église. Rechargez la page avant de continuer.");
  }
  return churchId;
}

/**
 * Église au titre de laquelle lire ou traiter un objet identifié : celle de l'objet si c'est
 * l'église affichée, l'église courante ou une église pilotée ; à défaut l'église affichée (et
 * l'appelant répond 404). Un lien de notification s'ouvre donc sans changer de contexte.
 */
export async function financeChurchFor(session: Session, objectChurchId: string | null | undefined): Promise<string | undefined> {
  const { getCurrentChurchId } = await import("@/lib/auth");
  const current = await getCurrentChurchId(session);
  if (!objectChurchId || objectChurchId === current) return current;
  if ((await delegatedCapabilities(session, objectChurchId)).size > 0) return objectChurchId;
  return current;
}
