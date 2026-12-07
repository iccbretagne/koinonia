import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { LogIn } from "lucide-react";
import QuickLoginPanel from "@/components/bookshop/QuickLoginPanel";
import { buttonClasses } from "@/components/ui/button-classes";
import { auth } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { tillByKey } from "@/modules/bookshop";
import { readTillCookie, TILL_COOKIE } from "../api/bookshop/quick-login/_cookie";

export const metadata: Metadata = { title: "Caisse de la librairie", robots: { index: false, follow: false } };

/**
 * Lien de démarrage de la caisse (spec 097, lot 8f, ADR-0037), à mettre en favori sur l'ordinateur
 * de la librairie. Connecté : direction la caisse. Sinon, un **poste enregistré** affiche un code
 * que le vendeur lit avec son téléphone ; un ordinateur non enregistré ne propose que la connexion
 * Google, sans rien dire de plus.
 */
export default async function CaisseStartPage() {
  const session = await auth();
  if (session?.user) redirect(paths.bookshop.caisse());

  const value = (await cookies()).get(TILL_COOKIE)?.value;
  const mine = value ? readTillCookie(`${TILL_COOKIE}=${value}`) : null;
  const till = mine ? await tillByKey(mine.id, mine.secret) : null;
  const google = (
    <Link href={`/?next=${encodeURIComponent(paths.bookshop.caisse())}`} className={buttonClasses(till ? "ghost" : "primary", till ? "sm" : "md")}>
      <LogIn aria-hidden="true" className="size-4" /> {till ? "Pas de téléphone ? Se connecter avec Google" : "Se connecter avec Google"}
    </Link>
  );

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-md flex-col justify-center gap-6 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-[22px] font-bold leading-7 text-ink">Caisse de la librairie</h1>
        <p className="text-[15px] leading-[22px] text-ink-muted">{till ? `Poste « ${till.name} »` : "Connectez-vous pour ouvrir la caisse."}</p>
      </header>
      {till ? (
        <QuickLoginPanel endpoint="/api/bookshop/public/till-login" footer={<div className="w-full border-t border-line pt-3">{google}</div>} />
      ) : (
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-sm text-ink-muted">Ce poste n&apos;est pas enregistré comme caisse : un responsable de la librairie peut l&apos;enregistrer dans Paramètres.</p>
          {google}
        </div>
      )}
    </main>
  );
}
