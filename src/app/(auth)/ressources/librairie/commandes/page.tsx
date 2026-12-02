import PageHeader from "@/components/ui/PageHeader";
import { getBookshopSettings, listClientOrders, listIncomingOrders, listShares, sharedSuppliers } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import OrdersClient from "./OrdersClient";

export default async function Page() {
  const { churchId, access } = await requireBookshopPage("commandes");
  const [suppliers, mine, incoming, shares, settings] = await Promise.all([
    access.order ? sharedSuppliers(churchId) : null,
    access.order ? listClientOrders(churchId) : null,
    access.manage ? listIncomingOrders(churchId) : null,
    access.manage ? listShares(churchId) : null,
    access.manage ? getBookshopSettings(churchId) : null,
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Commandes" description="Commander auprès d'une librairie qui partage son catalogue avec votre église, et traiter les commandes reçues d'autres églises." />
      <OrdersClient client={suppliers && mine ? { suppliers, orders: mine } : null} supplier={incoming && shares && settings ? { orders: incoming, shares, settings } : null} />
    </div>
  );
}
