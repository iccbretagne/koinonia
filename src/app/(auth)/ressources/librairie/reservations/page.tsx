import PageHeader from "@/components/ui/PageHeader";
import { prisma } from "@/lib/prisma";
import { getBookshopSettings, listBooks, listReservations } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import { reservationQuerySchema } from "@/modules/bookshop/schemas";
import ReservationsClient from "./ReservationsClient";

export default async function Page({ searchParams }: { readonly searchParams: Promise<{ status?: string }> }) {
  const { churchId, access } = await requireBookshopPage("reservations");
  const q = reservationQuerySchema.safeParse(await searchParams);
  const status = q.success ? q.data.status : undefined;
  const [reservations, books, settings, church] = await Promise.all([
    listReservations(churchId, { status }),
    listBooks(churchId, { active: true }),
    access.manage ? getBookshopSettings(churchId) : null,
    prisma.church.findUnique({ where: { id: churchId }, select: { slug: true } }),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Réservations" description="Réservations prises au comptoir ou depuis la vitrine publique. Une réservation ne bloque pas le stock ; elle devient une vente à la remise, à la caisse." />
      <ReservationsClient
        reservations={reservations}
        status={status ?? null}
        books={books.map((b) => ({ id: b.id, title: b.title, series: b.series, volume: b.volume, author: b.author, code: b.code }))}
        storefront={settings && church?.slug ? { ...settings, path: `/librairie/${church.slug}` } : null}
      />
    </div>
  );
}
