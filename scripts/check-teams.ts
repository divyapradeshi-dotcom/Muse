import "dotenv/config";
import { randomUUID } from "node:crypto";
import { db } from "../prisma/db";
import {
  createChatForUser,
  deleteChatForUser,
  ensureUser,
  getChatForUser,
  getMessageStatusForUser,
  getRemainingCreditsForUser,
  listChatsForUser,
  selectVariationForUser,
  sendPromptForUser,
  updateHeadlineForUser,
} from "../lib/data/chats";

let failures = 0;

function check(name: string, passed: boolean, detail?: string) {
  const suffix = detail ? ` (${detail})` : "";
  if (passed) {
    console.log(`PASS ${name}${suffix}`);
  } else {
    failures += 1;
    console.error(`FAIL ${name}${suffix}`);
  }
}

async function main() {
  const suffix = randomUUID().slice(0, 8);
  const userA = `test_team_user_a_${suffix}`;
  const userB = `test_team_user_b_${suffix}`;
  const org1 = `org_test_1_${suffix}`;
  const org2 = `org_test_2_${suffix}`;

  try {
    await ensureUser(userA);
    await ensureUser(userB);

    const personalA = { userId: userA, orgId: null };
    const teamA1 = { userId: userA, orgId: org1 };
    const teamB1 = { userId: userB, orgId: org1 };
    const teamB2 = { userId: userB, orgId: org2 };

    // 1. Personal chat stays isolated from teams
    const personalChat = await createChatForUser(personalA, {
      title: "Personal Watch",
    });
    check(
      "Personal chat visible in Personal workspace",
      (await listChatsForUser(personalA)).some((c) => c.id === personalChat.id)
    );
    check(
      "Personal chat NOT visible in Team 1",
      !(await listChatsForUser(teamA1)).some((c) => c.id === personalChat.id)
    );
    check(
      "Personal chat returns null from Team 1",
      (await getChatForUser(teamA1, personalChat.id)) === null
    );

    // 2. Team chat created by User A in org1 is visible to User B in org1, not org2 or Personal
    const teamChat = await createChatForUser(teamA1, {
      title: "Team Sneaker Launch",
    });
    const uploadA = await db.orm.public.Asset.create({
      userId: userA,
      chatId: teamChat.id,
      parentId: null,
      kind: "upload",
      cloudinaryPublicId: `admuse/${userA}/uploads/${randomUUID()}`,
      cloudinaryAssetId: `asset_upload_${randomUUID()}`,
      width: 1024,
      height: 1024,
      format: "png",
      bytes: 120000,
      headlineText: null,
    });
    await db.orm.public.Chat.where({ id: teamChat.id }).updateFirst({
      selectedAssetId: uploadA.id,
    });

    check(
      "Team chat visible to User A in org1",
      (await listChatsForUser(teamA1)).some((c) => c.id === teamChat.id)
    );
    check(
      "Team chat visible to User B in org1",
      (await listChatsForUser(teamB1)).some((c) => c.id === teamChat.id)
    );
    check(
      "Team chat NOT visible to User A in Personal",
      !(await listChatsForUser(personalA)).some((c) => c.id === teamChat.id)
    );
    check(
      "Team chat NOT visible to User B in org2",
      !(await listChatsForUser(teamB2)).some((c) => c.id === teamChat.id)
    );
    check(
      "Team chat returns null for User B in org2",
      (await getChatForUser(teamB2, teamChat.id)) === null
    );

    // 3. User A and User B both send prompts; each prompt retains its sender and charges its caller
    const creditsABefore = await getRemainingCreditsForUser(userA);
    const creditsBBefore = await getRemainingCreditsForUser(userB);

    const runA = await sendPromptForUser(
      teamA1,
      teamChat.id,
      "Minimalist studio podium",
      { requestId: `req-a-${randomUUID()}` }
    );
    await db.execute(
      db.raw.sql`
        UPDATE "Generation"
        SET "status" = 'succeeded', "finishedAt" = now()
        WHERE "messageId" = ${runA!.messageId}
      `
        .affectedCount()
        .build()
    );
    const runB = await sendPromptForUser(
      teamB1,
      teamChat.id,
      "Add warm sunset rim lighting",
      { requestId: `req-b-${randomUUID()}` }
    );

    check("User A prompt succeeded in team chat", runA !== null);
    check("User B prompt succeeded in team chat", runB !== null);

    const creditsAAfter = await getRemainingCreditsForUser(userA);
    const creditsBAfter = await getRemainingCreditsForUser(userB);
    check(
      "User A charged 2 credits for own prompt",
      creditsABefore - creditsAAfter === 2,
      `${creditsABefore} -> ${creditsAAfter}`
    );
    check(
      "User B charged 2 credits for own prompt",
      creditsBBefore - creditsBAfter === 2,
      `${creditsBBefore} -> ${creditsBAfter}`
    );

    const loadedByB = await getChatForUser(teamB1, teamChat.id);
    const userMessages =
      loadedByB?.messages.filter((m) => m.role === "user") ?? [];
    check(
      "Team chat has 2 user prompts with distinct senders",
      userMessages.length === 2 &&
        userMessages[0].sender?.userId === userA &&
        userMessages[1].sender?.userId === userB
    );

    // 4. Teammate B can poll status, select asset, and update headline on team chat
    const statusForB = runA?.messageId
      ? await getMessageStatusForUser(teamB1, runA.messageId)
      : null;
    const statusForOrg2 = runA?.messageId
      ? await getMessageStatusForUser(teamB2, runA.messageId)
      : null;
    check("User B in org1 can poll User A's message status", statusForB !== null);
    check("User B in org2 gets null for org1 message status", statusForOrg2 === null);

    const selectedByB = await selectVariationForUser(
      teamB1,
      teamChat.id,
      uploadA.id
    );
    check("User B can select asset in team chat", selectedByB !== null);

    const headlinedByB = await updateHeadlineForUser(
      teamB1,
      teamChat.id,
      "TEAM LAUNCH"
    );
    check(
      "User B can update headline in team chat",
      headlinedByB?.headline === "TEAM LAUNCH"
    );

    // 5. Cross-workspace delete is rejected; team member delete succeeds
    check(
      "User B in org2 cannot delete org1 chat",
      !(await deleteChatForUser(teamB2, teamChat.id))
    );
    check(
      "User B in org1 can delete team chat",
      await deleteChatForUser(teamB1, teamChat.id)
    );
  } finally {
    await db.orm.public.User.where({ id: userA }).deleteAndCount();
    await db.orm.public.User.where({ id: userB }).deleteAndCount();
  }

  if (failures > 0) {
    console.error(`\n${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll team workspace checks passed.");
  process.exit(0);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
