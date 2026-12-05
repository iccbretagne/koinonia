import { paths } from "@/lib/paths";
import { listBooks, listOrigins, stockOverview } from "@/modules/bookshop";
import { requireBookshopPage } from "@/modules/bookshop/auth";
import ImportUnavailable from "../_components/ImportUnavailable";
import ScannerClient from "./ScannerClient";

export default async function Page() {
  const { churchId, writable } = await requireBookshopPage("scanner");
  if (!writable) return <ImportUnavailable title="Scanner" />;
  const [books, stock, origins] = await Promise.all([listBooks(churchId, { active: true }), stockOverview(churchId), listOrigins(churchId, { includeArchived: false })]);
  const stockOf = new Map(stock.map((s) => [s.bookId, s]));
  return (
    <ScannerClient
      books={books.map((b) => {
        const s = stockOf.get(b.id);
        return {
          id: b.id,
          code: b.code,
          title: b.title,
          series: b.series,
          volume: b.volume,
          cover: b.hasCover ? `/api/bookshop/books/${b.id}/cover?v=${encodeURIComponent(b.updatedAt)}` : null,
          author: b.author, price: b.price, isPack: b.isPack, stock: s?.total ?? 0, byOrigin: s?.byOrigin ?? [] };
      })}
      origins={origins.map((o) => ({ id: o.id, name: o.name }))}
      exitHref={paths.bookshop()}
    />
  );
}
