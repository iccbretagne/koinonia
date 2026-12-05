import { errorResponse, successResponse } from "@/lib/api-utils";
import { createReservation, listReservations } from "@/modules/bookshop";
import { reservationInputSchema, reservationQuerySchema } from "@/modules/bookshop/schemas";
import { current, limit, userOf } from "../_shared";

export async function GET(request: Request) {
  try {
    const access = await current("sell");
    const q = reservationQuerySchema.parse(Object.fromEntries(new URL(request.url).searchParams));
    return successResponse(await listReservations(access.churchId, q));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const access = await current("sell");
    await limit(request, access);
    const input = reservationInputSchema.parse(await request.json());
    return successResponse(await createReservation(access.churchId, input, { source: "COUNTER", userId: userOf(access) }), 201);
  } catch (error) {
    return errorResponse(error);
  }
}
