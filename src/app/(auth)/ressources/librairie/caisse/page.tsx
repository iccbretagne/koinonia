import { signOut } from "@/lib/auth";
import { paths } from "@/lib/paths";
import { forgetPushDeviceOnSignOut } from "@/lib/push/sign-out";
import { currentSession, getReservation, sessionEventChoices, stockOverview, listBooks, usedMoments } from "@/modules/bookshop";
import { momentChoices } from "@/modules/bookshop/schemas";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import ImportUnavailable from "../_components/ImportUnavailable";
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

/** Réservation à remettre (`?reservation=`) : de cette église et encore ouverte, sinon ignorée. */
async function reservationToServe(churchId: string, id: string | undefined) {
  if (!id) return null;
  const r = await getReservation(churchId, id).catch(() => null);
  if (!r || (r.status !== "PENDING" && r.status !== "READY")) return null;
  return { id: r.id, label: r.customerName, lines: r.lines.map((l) => ({ bookId: l.bookId, quantity: l.quantity })) };
}

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ reservation?: string }> }) {
  const { churchId, access, writable, session: auth } = await requireBookshopPage("caisse");
  if (!writable) return <ImportUnavailable title="Caisse" />;
  const reservation = await reservationToServe(churchId, (await searchParams).reservation);
  const [session, books, stock, events, used] = await Promise.all([currentSession(churchId), listBooks(churchId, { active: true }), stockOverview(churchId), sessionEventChoices(churchId), usedMoments(churchId)]);
  const stockOf = new Map(stock.map((s) => [s.bookId, s.total]));
  return (
    <PosClient
      session={session}
      events={events}
      moments={momentChoices(used)}
      seller={auth.user.name ?? auth.user.email ?? "Vous"}
      exitHref={paths.bookshop()}
      salesHref={paths.bookshop.ventes()}
      books={books.map((b) => ({ id: b.id, code: b.code, title: b.title, series: b.series, volume: b.volume, author: b.author, price: b.price, isPack: b.isPack, stock: stockOf.get(b.id) ?? 0 }))}
      switchSeller={switchSeller}
      canManage={access.manage}
      reservation={reservation}
    />
  );
}
