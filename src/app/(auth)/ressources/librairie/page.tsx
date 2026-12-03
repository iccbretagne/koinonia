import { redirect } from "next/navigation";
import { ExternalLink } from "lucide-react";
import { buttonClasses } from "@/components/ui/button-classes";
import { prisma } from "@/lib/prisma";
import SpaceHome from "@/components/SpaceHome";
import { bookshopCards } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";

/**
 * Accueil de la librairie (spec 097) : une carte par écran accessible, redirection directe s'il
 * n'y en a qu'une. Sans aucune capacité, l'adresse répond comme inexistante.
 */
export default async function BookshopHomePage() {
  const { access, churchId } = await requireBookshopPage();
  const cards = bookshopCards(access);
  if (cards.length === 1) redirect(cards[0].href);
  // Vue client (lot 8a) : la vitrine, ouverte au public ou en aperçu pour les responsables.
  const church = access.manage ? await prisma.church.findUnique({ where: { id: churchId }, select: { slug: true } }) : null;
  const storefront = church?.slug ? (
    <a href={`/librairie/${church.slug}`} target="_blank" rel="noopener" className={buttonClasses("secondary")}>
      <ExternalLink aria-hidden="true" className="size-4" /> Voir la vitrine
    </a>
  ) : undefined;
  return <SpaceHome title="Librairie" cards={cards} headerAction={storefront} />;
}
