import { after } from "next/server";
import { z } from "zod";
import { requireWorkspace } from "@/lib/auth";
import { getMessageStatusForUser } from "@/lib/data/chats";
import { processMessageGenerations } from "@/lib/jobs/generations";

export const maxDuration = 120;

const messageIdSchema = z.string().trim().min(1).max(200);

export async function GET(
  _request: Request,
  context: { params: Promise<{ messageId: string }> }
) {
  const scope = await requireWorkspace();
  const params = await context.params;
  const parsed = messageIdSchema.safeParse(params.messageId);
  if (!parsed.success) {
    return Response.json(
      { error: "Invalid message id." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  const status = await getMessageStatusForUser(scope, parsed.data);
  if (!status) {
    return Response.json(
      { error: "Message not found." },
      { status: 404, headers: { "Cache-Control": "no-store" } }
    );
  }

  if (status.hasLive) {
    const messageId = status.messageId;
    after(async () => {
      await processMessageGenerations(messageId);
    });
  }

  return Response.json(status, {
    headers: { "Cache-Control": "no-store" },
  });
}
