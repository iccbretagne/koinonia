"use client";

import { useState } from "react";
import Tabs, { TabPanel } from "@/components/ui/Tabs";
import StatusChip, { type StatusTone } from "@/components/ui/StatusChip";
import type { BookshopClientOrderView, BookshopSharesView, BookshopSupplierOrderView } from "@/modules/bookshop";
import { ORDER_STATUS_LABEL, type OrderStatus } from "@/modules/bookshop/schemas";
import ClientOrders from "./ClientOrders";
import IncomingOrders from "./IncomingOrders";
import SharesPanel from "./SharesPanel";

const TONE: Record<OrderStatus, StatusTone> = {
  DRAFT: "neutral",
  SENT: "info",
  RECEIVED: "info",
  PREPARING: "warning",
  READY: "success",
  DELIVERED: "success",
  SETTLED: "neutral",
  CANCELLED: "danger",
};
export function OrderStatusChip({ status }: { readonly status: OrderStatus }) {
  return <StatusChip tone={TONE[status]}>{ORDER_STATUS_LABEL[status]}</StatusChip>;
}

interface Props {
  readonly client: { suppliers: { id: string; name: string }[]; orders: BookshopClientOrderView[] } | null;
  readonly supplier: { orders: BookshopSupplierOrderView[]; shares: BookshopSharesView; settings: { storefrontEnabled: boolean; storefrontIntro: string | null; lowStockThreshold: number } } | null;
}

/** Écran Commandes (spec 097, lot 7) : onglets selon les capacités de l'église courante. */
export default function OrdersClient({ client, supplier }: Props) {
  const pending = supplier?.orders.filter((o) => ["SENT", "RECEIVED", "PREPARING", "READY", "DELIVERED"].includes(o.status)).length ?? 0;
  const tabs = [
    ...(client ? [{ value: "commander", label: "Commander" }] : []),
    ...(supplier ? [{ value: "recues", label: pending ? `Reçues (${pending})` : "Reçues" }, { value: "partages", label: "Partages" }] : []),
  ];
  const [tab, setTab] = useState(tabs[0]?.value ?? "commander");
  return (
    <div className="flex flex-col gap-4">
      {tabs.length > 1 && <Tabs tabs={tabs} value={tab} onChange={setTab} idBase="bookshop-orders" ariaLabel="Commandes" />}
      {tab === "commander" && client && (
        <TabPanel idBase="bookshop-orders" value="commander">
          <ClientOrders suppliers={client.suppliers} orders={client.orders} />
        </TabPanel>
      )}
      {tab === "recues" && supplier && (
        <TabPanel idBase="bookshop-orders" value="recues">
          <IncomingOrders orders={supplier.orders} />
        </TabPanel>
      )}
      {tab === "partages" && supplier && (
        <TabPanel idBase="bookshop-orders" value="partages">
          <SharesPanel shares={supplier.shares} settings={supplier.settings} />
        </TabPanel>
      )}
    </div>
  );
}
