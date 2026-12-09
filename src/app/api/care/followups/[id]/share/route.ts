import { requireAuth } from "@/lib/auth";
import { successResponse, errorResponse } from "@/lib/api-utils";
import { setFollowupSharedWithBerger } from "@/modules/care";

async function share(params: Promise<{ id: string }>, shared: boolean) {
  try {
    const session = await requireAuth();
    const { id } = await params;
    return successResponse(await setFollowupSharedWithBerger({ id, session, shared }));
  } catch (error) {
    return errorResponse(error);
  }
}

export async function PUT(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return share(params, true);
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  return share(params, false);
}
