import { ApiError } from "@/lib/api-utils";
import { requireAuth } from "@/lib/auth";
import { requireFinanceChurchId } from "@/lib/finance-access";
import { requireShuttleAccess, requireShuttleManager, requireShuttleRead } from "@/modules/shuttle/auth";
import { entryInputSchema, RECEIPT_MAX_BYTES, type EntryInput } from "@/modules/shuttle/schemas";

/** Corps multipart : un justificatif de 10 Mo plus les données et l'enveloppe. */
const MAX_BODY_BYTES = 11 * 1024 * 1024;

type Access = Awaited<ReturnType<typeof requireShuttleAccess>>;
/** Lire, écrire (équipe ou compta), tenir le registre (compta). Sans précision : écrire. */
type Level = "read" | "write" | "manage";

function requireLevel(churchId: string, level: Level): Promise<Access> {
  if (level === "manage") return requireShuttleManager(churchId);
  return level === "read" ? requireShuttleRead(churchId) : requireShuttleAccess(churchId);
}

export function actorOf({ session, manager }: Access) {
  return { id: session.user.id!, name: session.user.name ?? session.user.email ?? "Un membre", manager };
}

/** Église affichée par l'espace Finances (spec 107), puis accès à son registre de la navette. */
export async function currentChurchAccess(level: Level = "write") {
  const session = await requireAuth();
  const churchId = await requireFinanceChurchId(session);
  const access = await requireLevel(churchId, level);
  return { churchId, ...access };
}

/**
 * Lit une saisie de ligne en multipart (`data` JSON + `file` facultatif), taille bornée **avant**
 * toute lecture du corps.
 */
export async function readEntryForm(request: Request) {
  const length = request.headers.get("content-length");
  if (!length) throw new ApiError(411, "Longueur du corps requise");
  if (Number(length) > MAX_BODY_BYTES) throw new ApiError(413, "Le justificatif dépasse 10 Mo.");
  const form = await request.formData();
  const raw = form.get("data");
  if (typeof raw !== "string") throw new ApiError(400, "Données manquantes");
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new ApiError(400, "Données illisibles");
  }
  const input = entryInputSchema.parse(parsed);
  const file = form.get("file");
  if (file !== null && !(file instanceof File)) throw new ApiError(400, "Justificatif invalide");
  if (file && file.size > RECEIPT_MAX_BYTES) throw new ApiError(400, "Le justificatif dépasse 10 Mo.");
  return { input, file: file && file.size > 0 ? file : null };
}

/**
 * Accès à une ligne : l'église qui fait foi est celle de la ligne, jamais le contexte affiché.
 * Une ligne inconnue répond 404.
 */
export async function entryAccess(entryId: string, level: Level = "write") {
  const { getEntryChurchId } = await import("@/modules/shuttle");
  const churchId = await getEntryChurchId(entryId);
  if (!churchId) throw new ApiError(404, "Ligne introuvable");
  const access = await requireLevel(churchId, level);
  return { churchId, ...access };
}

/**
 * Abondement remis depuis un compte de trésorerie (spec 076, ADR-0027) : contrôlé ici, couche
 * qui seule importe la navette et la trésorerie. Compte actif de l'église ; mois ouvert dans la
 * trésorerie pour la nouvelle date et, en correction ou suppression, pour l'ancienne. Refusé si
 * la trésorerie est désactivée.
 */
export async function assertTreasuryLink(
  churchId: string,
  input: EntryInput | null,
  existing?: { treasuryAccountId: string | null; date: Date } | null
) {
  const accountId = input?.kind === "FUNDING" ? input.treasuryAccountId : null;
  const { registry } = await import("@/lib/registry");
  if (!registry.has("treasury")) {
    if (accountId) throw new ApiError(400, "La trésorerie n'est pas activée");
    return;
  }
  if (!accountId && !existing?.treasuryAccountId) return;
  const { assertTreasuryDateOpen, getActiveTreasuryAccount } = await import("@/modules/treasury");
  // Ajouter, changer ou retirer une ligne du registre de la trésorerie demande d'y avoir accès.
  await (await import("@/modules/treasury/auth")).requireTreasuryAccess(churchId, "read");
  if (accountId && input) {
    await getActiveTreasuryAccount(churchId, accountId);
    await assertTreasuryDateOpen(churchId, new Date(`${input.date}T00:00:00Z`));
  }
  if (existing?.treasuryAccountId) await assertTreasuryDateOpen(churchId, existing.date);
}
