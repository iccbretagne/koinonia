import { errorResponse } from "@/lib/api-utils";
import { bookshopStats, statsWorkbook } from "@/modules/bookshop";
import { statsQuerySchema } from "@/modules/bookshop/schemas";
import { current } from "../../_shared";

export async function GET(request: Request) {
  try {
    const { churchId } = await current("view");
    const q = statsQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    const stats = await bookshopStats(churchId, q);
    const body = await statsWorkbook(stats);
    return new Response(new Uint8Array(body), {
      headers: {
        "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="librairie-${stats.period.from}-${stats.period.to}.xlsx"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    return errorResponse(error);
  }
}
