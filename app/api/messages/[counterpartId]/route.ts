import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/rbac";
import { errorResponse } from "@/lib/api/respond";
import { loadThread, resolveViewer, sendMessage } from "@/lib/messages/service";
import { MESSAGE_MAX_LENGTH } from "@/lib/messages/dto";

// Threads are addressed by the counterpart's profile id, not a thread id: an
// assigned student/teacher pair who have never spoken have no thread row yet
// (see lib/messages/service.ts).

export async function GET(_request: NextRequest, { params }: { params: Promise<{ counterpartId: string }> }) {
  try {
    const user = await requireUser();
    const viewer = await resolveViewer(user);
    const { counterpartId } = await params;
    const thread = await loadThread(viewer, counterpartId);
    return NextResponse.json({ thread });
  } catch (error) {
    return errorResponse(error);
  }
}

const sendSchema = z.object({
  body: z.string().trim().min(1, "Write something first").max(MESSAGE_MAX_LENGTH),
});

export async function POST(request: NextRequest, { params }: { params: Promise<{ counterpartId: string }> }) {
  try {
    const user = await requireUser();
    const viewer = await resolveViewer(user);
    const { counterpartId } = await params;
    const { body } = sendSchema.parse(await request.json());

    const message = await sendMessage(viewer, counterpartId, body);
    return NextResponse.json({ message }, { status: 201 });
  } catch (error) {
    return errorResponse(error);
  }
}
