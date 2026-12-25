import "dotenv/config";
import { randomUUID } from "node:crypto";
import {
  deletePersonalDataAndDetachTeamRows,
  ensureUser,
} from "@/lib/data/chats";
import { db } from "@/prisma/db";

async function main() {
  const userId = `test_del_${randomUUID()}`;
  const orgId = `org_del_${randomUUID()}`;
  const month = new Date().toISOString().slice(0, 7);

  await ensureUser(userId);

  const personalChat = await db.orm.public.Chat.create({
    userId,
    organizationId: null,
    title: "Personal test chat",
  });
  await db.orm.public.Message.create({
    chatId: personalChat.id,
    userId,
    role: "user",
    prompt: "Personal prompt",
  });
  await db.orm.public.Usage.create({
    userId,
    usageScope: `user:${userId}`,
    month,
    used: 2,
  });

  const teamChat = await db.orm.public.Chat.create({
    userId,
    organizationId: orgId,
    title: "Team test chat",
  });
  const teamMessage = await db.orm.public.Message.create({
    chatId: teamChat.id,
    userId,
    role: "user",
    prompt: "Team prompt",
  });
  const teamUsage = await db.orm.public.Usage.create({
    userId,
    usageScope: `org:${orgId}`,
    month,
    used: 3,
  });

  // 1st run: deletes personal data & detaches team rows
  await deletePersonalDataAndDetachTeamRows(userId);
  // 2nd run: proves idempotency on retry
  await deletePersonalDataAndDetachTeamRows(userId);

  const userAfter = await db.orm.public.User.where({ id: userId }).first();
  const personalChatAfter = await db.orm.public.Chat.where({
    id: personalChat.id,
  }).first();
  const personalUsageAfter = await db.orm.public.Usage.where({
    usageScope: `user:${userId}`,
  }).first();
  const teamChatAfter = await db.orm.public.Chat.where({
    id: teamChat.id,
  }).first();
  const teamMessageAfter = await db.orm.public.Message.where({
    id: teamMessage.id,
  }).first();
  const teamUsageAfter = await db.orm.public.Usage.where({
    id: teamUsage.id,
  }).first();

  if (userAfter !== null) throw new Error("Expected User row to be deleted");
  if (personalChatAfter !== null)
    throw new Error("Expected Personal Chat to be deleted");
  if (personalUsageAfter !== null)
    throw new Error("Expected Personal Usage to be deleted");
  if (!teamChatAfter || teamChatAfter.userId !== null)
    throw new Error("Expected Team Chat to survive with userId = null");
  if (!teamMessageAfter || teamMessageAfter.userId !== null)
    throw new Error("Expected Team Message to survive with userId = null");
  if (!teamUsageAfter || teamUsageAfter.userId !== null)
    throw new Error("Expected Team Usage to survive with userId = null");

  // Clean up test team rows
  await db.orm.public.Chat.where({ id: teamChat.id }).deleteAndCount();
  await db.orm.public.Usage.where({ id: teamUsage.id }).deleteAndCount();

  console.log("check-profile-delete: PASS");
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
