import "dotenv/config";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import {
  createChatForUser,
  sendPromptForUser,
  InsufficientCreditsError,
} from "@/lib/data/chats";
import { resolveWorkspaceEntitlements } from "@/lib/entitlements";
import { db } from "@/prisma/db";

async function main() {
  const testUserId = `user_credit_test_${randomUUID()}`;
  const testOrgId = `org_credit_test_${randomUUID()}`;
  const month = new Date().toISOString().slice(0, 7);
  const scope = { userId: testUserId, orgId: null };

  const freeEnt = resolveWorkspaceEntitlements({
    userId: testUserId,
    orgId: null,
    orgRole: null,
    has: () => false,
  });
  assert.equal(freeEnt.planKey, "free");
  assert.equal(freeEnt.monthlyLimit, 10);
  assert.equal(freeEnt.maxVariations, 2);
  assert.equal(freeEnt.hdDownload, false);
  assert.equal(freeEnt.fullHistory, false);

  const proEnt = resolveWorkspaceEntitlements({
    userId: testUserId,
    orgId: null,
    orgRole: null,
    has: (q) => "plan" in q && q.plan === "pro",
  });
  assert.equal(proEnt.planKey, "pro");
  assert.equal(proEnt.monthlyLimit, 200);
  assert.equal(proEnt.maxVariations, 4);
  assert.equal(proEnt.hdDownload, true);
  assert.equal(proEnt.fullHistory, true);

  const unpaidTeamAdmin = resolveWorkspaceEntitlements({
    userId: testUserId,
    orgId: testOrgId,
    orgRole: "org:admin",
    has: () => false,
  });
  assert.equal(unpaidTeamAdmin.planKey, "team_unpaid");
  assert.equal(unpaidTeamAdmin.canGenerate, false);
  assert.equal(unpaidTeamAdmin.canUpgrade, true);

  const unpaidTeamMember = resolveWorkspaceEntitlements({
    userId: testUserId,
    orgId: testOrgId,
    orgRole: "org:member",
    has: () => false,
  });
  assert.equal(unpaidTeamMember.canGenerate, false);
  assert.equal(unpaidTeamMember.canUpgrade, false);

  const paidTeam = resolveWorkspaceEntitlements({
    userId: testUserId,
    orgId: testOrgId,
    orgRole: "org:member",
    has: (q) => "plan" in q && q.plan === "team",
  });
  assert.equal(paidTeam.planKey, "team");
  assert.equal(paidTeam.monthlyLimit, 600);
  assert.equal(paidTeam.maxVariations, 4);
  assert.equal(paidTeam.usageScope, `org:${testOrgId}`);

  try {
    const personalChat = await createChatForUser(scope, {
      title: "Credit Check Personal",
      upload: {
        publicId: `uploads/${testUserId}/${randomUUID()}`,
        assetId: `asset_${randomUUID()}`,
        width: 1024,
        height: 1024,
        format: "png",
        bytes: 12345,
        url: "https://res.cloudinary.com/demo/image/upload/sample.png",
      },
    });
    const teamChat = await createChatForUser(
      { userId: testUserId, orgId: testOrgId },
      { title: "Credit Check Team" }
    );

    // 1. Unpaid team cannot generate
    await assert.rejects(
      () =>
        sendPromptForUser(
          { userId: testUserId, orgId: testOrgId },
          teamChat.id,
          "Unpaid team prompt",
          {
            requestId: `unpaid-${randomUUID()}`,
            mode: "generate",
            entitlements: unpaidTeamAdmin,
          }
        ),
      InsufficientCreditsError
    );

    // 2. Idempotency: double-click with same requestId charges only once (2 credits on Free)
    const dupKey = `dup-${randomUUID()}`;
    const first = await sendPromptForUser(scope, personalChat.id, "First prompt", {
      requestId: dupKey,
      mode: "generate",
      entitlements: freeEnt,
    });
    const second = await sendPromptForUser(scope, personalChat.id, "First prompt", {
      requestId: dupKey,
      mode: "generate",
      entitlements: freeEnt,
    });
    assert.ok(first && second);
    assert.equal(first.messageId, second.messageId);

    let usageRow = await db.orm.public.Usage.where({
      usageScope: freeEnt.usageScope,
      month,
    }).first();
    assert.equal(usageRow?.used, 2);

    // 3. Failure refund: mark the 2 queued generations as failed and refund
    const gens = await db.orm.public.Generation.where({
      messageId: first.messageId,
    }).all();
    assert.equal(gens.length, 2);

    for (const gen of gens) {
      await db.transaction(async (tx) => {
        const updated = await tx.orm.public.Generation.where({
          id: gen.id,
          status: "queued",
        }).updateFirst({
          status: "failed",
          errorMessage: "Simulated failure",
          finishedAt: new Date(),
        });
        assert.ok(updated);
        const refund = await tx
          .execute(
            tx.raw.sql`
              UPDATE "Usage"
              SET "used" = "used" - ${updated.cost}, "updatedAt" = now()
              WHERE "usageScope" = ${updated.usageScope}
                AND "month" = ${updated.usageMonth}
                AND "used" >= ${updated.cost}
            `.affectedCount()
              .build()
          );
        assert.equal(refund.affectedRows, 1);
      });
    }

    usageRow = await db.orm.public.Usage.where({
      usageScope: freeEnt.usageScope,
      month,
    }).first();
    assert.equal(usageRow?.used, 0);

    // 4. 5 concurrent requests across 5 chats sharing the same Free usageScope
    //    (limit=10, 6 pre-used = 4 left, each costs 2 -> exactly 2 succeed, 3 fail)
    const raceChats = await Promise.all(
      Array.from({ length: 5 }, (_, idx) =>
        createChatForUser(scope, {
          title: `Race Chat ${idx}`,
          upload: {
            publicId: `uploads/${testUserId}/${randomUUID()}`,
            assetId: `asset_${randomUUID()}`,
            width: 1024,
            height: 1024,
            format: "png",
            bytes: 12345,
            url: "https://res.cloudinary.com/demo/image/upload/sample.png",
          },
        })
      )
    );

    await db.execute(
      db.raw.sql`
        UPDATE "Usage"
        SET "used" = 6
        WHERE "usageScope" = ${freeEnt.usageScope} AND "month" = ${month}
      `.affectedCount()
        .build()
    );

    const results = await Promise.allSettled(
      raceChats.map((raceChat, idx) =>
        sendPromptForUser(scope, raceChat.id, `Concurrent ${idx}`, {
          requestId: `race-${idx}-${randomUUID()}`,
          mode: "generate",
          entitlements: freeEnt,
        })
      )
    );

    const succeeded = results.filter((r) => r.status === "fulfilled").length;
    const failed = results.filter((r) => r.status === "rejected").length;
    assert.equal(succeeded, 2);
    assert.equal(failed, 3);

    usageRow = await db.orm.public.Usage.where({
      usageScope: freeEnt.usageScope,
      month,
    }).first();
    assert.equal(usageRow?.used, 10);

    console.log(
      "check:credits passed: entitlements, unpaid team block, idempotency, failure refund, and 5-way race all verified."
    );
  } finally {
    await db.orm.public.User.where({ id: testUserId }).deleteAll();
  }
}

main()
  .catch((err) => {
    console.error("check:credits failed:", err);
    process.exitCode = 1;
  })
  .finally(() => {
    process.exit(process.exitCode ?? 0);
  });
