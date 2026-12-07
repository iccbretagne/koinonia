import { notFound } from "next/navigation";
import { Smartphone } from "lucide-react";
import Alert from "@/components/ui/Alert";
import PageHeader from "@/components/ui/PageHeader";
import { requireAuth } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { prisma } from "@/lib/prisma";
import { quickLoginByToken, tillName } from "@/modules/bookshop";
import { getBookshopAccess } from "@/modules/bookshop/auth";
import ApproveButton from "./ApproveButton";

/**
 * Connexion rapide à la caisse (spec 097, lot 8f, ADR-0037) : écran ouvert sur le téléphone en
 * lisant le QR de l'ordinateur. L'église qui fait foi est celle du code ; sans droit d'y vendre,
 * l'écran n'existe pas (404), comme le reste de la librairie.
 */
export default async function Page({ params }: { readonly params: Promise<{ token: string }> }) {
  const session = await requireAuth();
  const { token } = await params;
  const found = await quickLoginByToken(token);
  if (!found || !(await getBookshopAccess(session, found.churchId)).sell) notFound();

  // D'où vient le code : le compte connecté sur l'ordinateur, ou le poste de caisse enregistré.
  const atDesk = found.createdById ? await prisma.user.findUnique({ where: { id: found.createdById }, select: { name: true } }) : null;
  const till = found.tillId ? await tillName(found.tillId) : null;
  const desk = till ? `Le poste de caisse « ${till} »` : `L'ordinateur de la caisse${atDesk?.name ? `, ouvert par ${atDesk.name},` : ""}`;
  const me = session.user.displayName ?? session.user.name ?? session.user.email;
  return (
    <div className="mx-auto flex w-full max-w-md flex-col gap-4">
      <PageHeader title="Prendre la caisse" description="Ouvrir votre session sur l'ordinateur de la caisse, sans vous reconnecter." />
      {found.usable ? (
        <>
          <div className="flex items-start gap-3 rounded-card border border-line bg-surface p-4">
            <Smartphone aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand-text" />
            <p className="text-ink">
              {desk} passera sous votre compte, <strong>{me}</strong>. Les ventes suivantes
              porteront votre nom.
            </p>
          </div>
          <Alert tone="warning">Ne confirmez que si vous êtes devant la caisse et venez de lire son code vous-même.</Alert>
          <ApproveButton token={token} caisseHref={paths.bookshop()} />
        </>
      ) : (
        <Alert tone="info" title="Ce code a expiré ou a déjà servi.">
          Sur l&apos;ordinateur de la caisse, touchez « Changer de vendeur » pour afficher un nouveau code, puis lisez-le à nouveau.
        </Alert>
      )}
    </div>
  );
}
