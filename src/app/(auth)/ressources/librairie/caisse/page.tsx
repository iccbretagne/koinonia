import { signOut } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { forgetPushDeviceOnSignOut } from "@/lib/push/sign-out";
import { currentSession, sessionEventChoices, stockOverview, listBooks } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import PosClient from "./PosClient";

/**
 * « Changer de vendeur » (décision du 2026-12-02) : déconnecte le compte et ramène à la
 * connexion, puis directement à la caisse. La session de caisse reste ouverte.
 */
async function switchSeller() {
  "use server";
  await forgetPushDeviceOnSignOut();
  await signOut({ redirectTo: `/?next=${encodeURIComponent(paths.bookshop.caisse())}` });
}

export default async function Page() {
  const { churchId, access, session: auth } = await requireBookshopPage("caisse");
  const [session, books, stock, events] = await Promise.all([currentSession(churchId), listBooks(churchId, { active: true }), stockOverview(churchId), sessionEventChoices(churchId)]);
  const stockOf = new Map(stock.map((s) => [s.bookId, s.total]));
  return (
    <PosClient
      session={session}
      events={events}
      seller={auth.user.name ?? auth.user.email ?? "Vous"}
      exitHref={paths.bookshop()}
      salesHref={paths.bookshop.ventes()}
      books={books.map((b) => ({ id: b.id, code: b.code, title: b.title, author: b.author, price: b.price, isPack: b.isPack, stock: stockOf.get(b.id) ?? 0 }))}
      switchSeller={switchSeller}
      canManage={access.manage}
    />
  );
}
