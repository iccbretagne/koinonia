import { redirect } from "next/navigation";
import SpaceHome from "@/components/SpaceHome";
import { bookshopCards } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";

/**
 * Accueil de la librairie (spec 097) : une carte par écran accessible, redirection directe s'il
 * n'y en a qu'une. Sans aucune capacité, l'adresse répond comme inexistante.
 */
export default async function BookshopHomePage() {
  const { access } = await requireBookshopPage();
  const cards = bookshopCards(access);
  if (cards.length === 1) redirect(cards[0].href);
  return <SpaceHome title="Librairie" cards={cards} />;
}
