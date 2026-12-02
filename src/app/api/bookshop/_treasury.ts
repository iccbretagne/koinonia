import { ApiError } from "@/lib/api-utils";
import { registry } from "@/lib/registry";

/**
 * Compte de trésorerie de l'église d'un mouvement de la librairie (« Remis sur », « Payé depuis »,
 * spec 097 lot 4, ADR-0027) : validé ici, couche qui seule importe la librairie et la trésorerie.
 * Compte actif de l'église, mois ouvert ; refusé si la trésorerie est désactivée.
 */
export async function resolveTreasuryAccount(churchId: string, accountId: string | null, date: string) {
  if (!accountId) return null;
  if (!registry.has("treasury")) throw new ApiError(400, "La trésorerie n'est pas activée");
  const { assertTreasuryDateOpen, getActiveTreasuryAccount } = await import("@/modules/treasury");
  await getActiveTreasuryAccount(churchId, accountId);
  await assertTreasuryDateOpen(churchId, new Date(`${date}T12:00:00.000Z`));
  return accountId;
}

/** Suppression d'une ligne reprise par la trésorerie : son mois doit être ouvert. */
export async function assertRemovable(link: { churchId: string; date: string; treasuryAccountId: string | null }) {
  if (!link.treasuryAccountId || !registry.has("treasury")) return;
  const { assertTreasuryDateOpen } = await import("@/modules/treasury");
  await assertTreasuryDateOpen(link.churchId, new Date(`${link.date}T12:00:00.000Z`));
}

/** Comptes actifs proposés à l'écran ; vide si la trésorerie est désactivée. */
export async function treasuryAccountChoices(churchId: string) {
  if (!registry.has("treasury")) return [];
  const { listAccounts } = await import("@/modules/treasury");
  return (await listAccounts(churchId, { includeArchived: false })).map((a) => ({ id: a.id, name: a.name }));
}
