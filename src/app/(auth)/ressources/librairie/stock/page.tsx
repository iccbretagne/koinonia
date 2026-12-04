import PageHeader from "@/components/ui/PageHeader";
import { listAdjustments, listBooks, listLooseReceipts, listOrigins, listReceiptBatches, stockOverview } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import StockClient from "./StockClient";

export default async function Page() {
  const { churchId, access, writable } = await requireBookshopPage("stock");
  const [stock, origins, receipts, batches, adjustments, books] = await Promise.all([
    stockOverview(churchId),
    listOrigins(churchId),
    listLooseReceipts(churchId),
    listReceiptBatches(churchId),
    listAdjustments(churchId),
    listBooks(churchId),
  ]);
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Stock" description="Le stock se constate : réceptions, ajustements et ventes. Une erreur se corrige par un ajustement." />
      <StockClient
        stock={stock}
        origins={origins}
        receipts={receipts}
        batches={batches}
        adjustments={adjustments}
        books={books.filter((b) => !b.isPack).map((b) => ({ id: b.id, title: b.title, code: b.code, active: b.active }))}
        canWrite={writable && (access.sell || access.manage)}
        canManage={writable && access.manage}
      />
    </div>
  );
}
