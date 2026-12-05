import { ApiError } from "@/lib/api-utils";
import { requireRateLimit, RATE_LIMIT_MUTATION } from "@/lib/rate-limit";
import { requireBookshop, requireCurrentBookshop } from "@/modules/bookshop/auth";
import { assertBookshopWritable, type BookshopCapability } from "@/modules/bookshop";

type Access = Awaited<ReturnType<typeof requireBookshop>>;

/** Garde dans l'église courante. */
export const current = (capability: BookshopCapability | readonly BookshopCapability[]) => requireCurrentBookshop(capability);

/** Écritures de stock (réception, ajustement, inventaire) : équipe ou gestion. */
export const STOCK_WRITE = ["sell", "manage"] as const;

/**
 * Garde pour une route qui vise un objet : l'église qui fait foi est celle de l'objet, jamais le
 * contexte affiché. Objet inconnu : 404.
 */
export async function forObject(churchId: string | null, capability: BookshopCapability | readonly BookshopCapability[], notFound: string) {
  if (!churchId) throw new ApiError(404, notFound);
  return requireBookshop(capability, churchId);
}

/** Auteur d'une écriture de stock ; `manage` applique ses ajustements d'office. */
export const actorOf = ({ session, access }: Access) => ({ id: session.user.id!, manage: access.manage });

export const userOf = ({ session }: Access) => session.user.id!;

/**
 * Toute écriture de la librairie : débit limité, puis refus pendant la reprise d'eLib (lot 2) —
 * l'église est celle de la garde, donc celle de l'objet visé.
 */
export async function limit(request: Request, { session, churchId }: Access) {
  requireRateLimit(request, { prefix: `bookshop:${session.user.id}`, ...RATE_LIMIT_MUTATION });
  await assertBookshopWritable(churchId);
}

/** Booléen de requête : « 1 »/« true » ou « 0 »/« false », sinon absent. */
export function boolParam(value: string | null): boolean | undefined {
  if (value === "1" || value === "true") return true;
  if (value === "0" || value === "false") return false;
  return undefined;
}
