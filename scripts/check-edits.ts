import "dotenv/config";
import { randomUUID } from "node:crypto";
import { db } from "../prisma/db";
import {
  buildGenerativeEditEffect,
  encodeTransformationPrompt,
  signedGenerativeEffectUrl,
} from "../lib/cloudinary/edits";
import {
  GenerationInputError,
  createChatForUser,
  getChatForUser,
  getRemainingCreditsForUser,
  retryVariationForUser,
  selectVariationForUser,
  sendPromptForUser,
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

async function expectError(
  name: string,
  fn: () => Promise<unknown>,
  expectedType?: new (...args: never[]) => Error
) {
  try {
    await fn();
    check(name, false, "expected error but succeeded");
  } catch (error) {
    if (expectedType && !(error instanceof expectedType)) {
      check(
        name,
        false,
        `expected ${expectedType.name}, got ${
          error instanceof Error ? error.name : typeof error
        }`
      );
      return;
    }
    check(name, true);
  }
}

async function main() {
  // 1. Prompt encoding & signed URL unit checks
  const trickyPrompt = "a, b; c/d (e) 50%_test";
  const encoded = encodeTransformationPrompt(trickyPrompt);
  check(
    "encodeTransformationPrompt escapes delimiters and percent",
    !encoded.includes(",") &&
      !encoded.includes(";") &&
      !encoded.includes("/") &&
      !encoded.includes("(") &&
      !encoded.includes(")") &&
      !encoded.includes("_") &&
      !encoded.includes(" ") &&
      encoded.includes("%25")
  );
  check(
    "buildGenerativeEditEffect formats background and remove",
    buildGenerativeEditEffect("background", "a, b") ===
      "gen_background_replace:prompt_a%2C%20b" &&
      buildGenerativeEditEffect("remove", "a/b") ===
        "gen_remove:prompt_a%2Fb"
  );

  if (
    process.env.CLOUDINARY_CLOUD_NAME &&
    process.env.CLOUDINARY_API_KEY &&
    process.env.CLOUDINARY_API_SECRET
  ) {
    const url = signedGenerativeEffectUrl({
      publicId: "generations/test-id",
      effect: buildGenerativeEditEffect("remove", trickyPrompt),
    });
    check(
      "signedGenerativeEffectUrl produces authenticated signed URL",
      url.includes("/image/authenticated/s--") &&
        url.includes("e_gen_remove:prompt_")
    );
  }

  // 2. DB-backed invariants (no external Cloudinary calls)
  const suffix = Date.now().toString(36);
  const userA = `check_edits_a_${suffix}`;
  const userB = `check_edits_b_${suffix}`;

  try {
    const chatA = await createChatForUser(userA, { title: "Edit Check" });

    // Create an upload asset and a sample asset
    const uploadAsset = await db.orm.public.Asset.create({
      userId: userA,
      chatId: chatA.id,
      parentId: null,
      kind: "upload",
      cloudinaryPublicId: `admuse/${userA}/uploads/${randomUUID()}`,
      cloudinaryAssetId: `asset_upload_${suffix}`,
      width: 512,
      height: 512,
      format: "png",
      bytes: 1024,
      headlineText: null,
    });

    const sampleAsset = await db.orm.public.Asset.create({
      userId: userA,
      chatId: chatA.id,
      parentId: null,
      kind: "variation",
      cloudinaryPublicId: "sample/perfume",
      cloudinaryAssetId: "/admuse-assets/samples/samples (2).png",
      width: 512,
      height: 512,
      format: "png",
      bytes: 1024,
      headlineText: null,
    });

    // No selection -> refuse without charging
    await expectError(
      "refuse edit when nothing is selected",
      () =>
        sendPromptForUser(userA, chatA.id, "darker background", {
          mode: "edit",
        }),
      GenerationInputError
    );
    check(
      "credits unchanged after no-selection refusal",
      (await getRemainingCreditsForUser(userA)) === 10
    );

    // Raw upload selected -> refuse without charging
    await selectVariationForUser(userA, chatA.id, uploadAsset.id);
    await expectError(
      "refuse edit when raw upload is selected",
      () =>
        sendPromptForUser(userA, chatA.id, "darker background", {
          mode: "edit",
        }),
      GenerationInputError
    );

    // Sample asset selected -> refuse without charging
    await selectVariationForUser(userA, chatA.id, sampleAsset.id);
    await expectError(
      "refuse edit when sample asset is selected",
      () =>
        sendPromptForUser(userA, chatA.id, "darker background", {
          mode: "edit",
        }),
      GenerationInputError
    );
    check(
      "credits unchanged after upload/sample refusals",
      (await getRemainingCreditsForUser(userA)) === 10
    );

    // Create a real generated variation V1 (plus sampleAsset is non-upload, so V1 is index 1, realV1 is index 2;
    // delete sampleAsset first so V1 is cleanly version 1)
    await db.orm.public.Asset.where({ id: sampleAsset.id, userId: userA }).deleteAndCount();

    const realV1 = await db.orm.public.Asset.create({
      userId: userA,
      chatId: chatA.id,
      parentId: uploadAsset.id,
      kind: "variation",
      cloudinaryPublicId: `generations/${randomUUID()}`,
      cloudinaryAssetId: `asset_v1_${suffix}`,
      width: 1024,
      height: 1024,
      format: "png",
      bytes: 2048,
      headlineText: null,
    });
    await selectVariationForUser(userA, chatA.id, realV1.id);

    // Edit with attached upload -> refuse without charging
    await expectError(
      "refuse edit with attached upload",
      () =>
        sendPromptForUser(userA, chatA.id, "darker background", {
          mode: "edit",
          upload: {
            publicId: uploadAsset.cloudinaryPublicId,
            assetId: uploadAsset.cloudinaryAssetId,
            width: 512,
            height: 512,
            format: "png",
            bytes: 1024,
            url: "https://example.com/u.png",
          },
        }),
      GenerationInputError
    );

    // Ownership isolation for userB
    check(
      "foreign user cannot getChatForUser",
      (await getChatForUser(userB, chatA.id)) === null
    );
    check(
      "foreign user cannot selectVariationForUser",
      (await selectVariationForUser(userB, chatA.id, realV1.id)) === null
    );
    check(
      "foreign user cannot sendPromptForUser",
      (await sendPromptForUser(userB, chatA.id, "steal", { mode: "edit" })) ===
        null
    );

    // Valid edit reserves 1 credit and creates 1 queued generation
    const reqId1 = randomUUID();
    const run1 = await sendPromptForUser(userA, chatA.id, "blue lighting", {
      mode: "edit",
      requestId: reqId1,
    });
    check("edit run created", run1 !== null && Boolean(run1.messageId));
    check(
      "edit reserves exactly 1 credit",
      (await getRemainingCreditsForUser(userA)) === 9
    );

    const gens1 = await db.orm.public.Generation.where({
      userId: userA,
      messageId: run1!.messageId,
    }).all();
    check(
      "edit creates 1 generation row with correct action and source",
      gens1.length === 1 &&
        gens1[0].action === "edit" &&
        gens1[0].cost === 1 &&
        gens1[0].variationIndex === 0 &&
        gens1[0].sourceAssetId === realV1.id &&
        gens1[0].status === "queued"
    );

    // Duplicate idempotency returns same run without extra charge
    const dupRun = await sendPromptForUser(userA, chatA.id, "blue lighting", {
      mode: "edit",
      requestId: reqId1,
    });
    check(
      "duplicate idempotency returns existing messageId",
      dupRun?.messageId === run1!.messageId
    );
    check(
      "duplicate idempotency charges nothing",
      (await getRemainingCreditsForUser(userA)) === 9
    );

    // Concurrent race with different requestId for same source/action/slot rolls back
    await expectError(
      "concurrent live job for same source/action/slot is rejected",
      () =>
        sendPromptForUser(userA, chatA.id, "another edit", {
          mode: "edit",
          requestId: randomUUID(),
        }),
      GenerationInputError
    );
    check(
      "concurrent race rollback charges nothing",
      (await getRemainingCreditsForUser(userA)) === 9
    );

    // Foreign user cannot retry userA's generation
    check(
      "foreign user cannot retryVariationForUser",
      (await retryVariationForUser(userB, chatA.id, gens1[0].id)) === null
    );

    // Simulate failure + refund atomically, then retry
    await db.transaction(async (tx) => {
      await tx.orm.public.Generation.where({
        id: gens1[0].id,
        userId: userA,
      }).updateFirst({
        status: "failed",
        errorMessage: "Simulated failure",
        finishedAt: new Date(),
      });
      await tx.execute(
        tx.raw.sql`
          UPDATE "Usage"
          SET "used" = "used" - 1, "updatedAt" = now()
          WHERE "userId" = ${userA} AND "used" >= 1
        `
          .affectedCount()
          .build()
      );
    });
    check(
      "failure refund restores credit to 10",
      (await getRemainingCreditsForUser(userA)) === 10
    );

    const retried = await retryVariationForUser(userA, chatA.id, gens1[0].id);
    check("retryVariationForUser succeeds after failure", retried !== null);
    check(
      "retry reserves 1 new credit",
      (await getRemainingCreditsForUser(userA)) === 9
    );

    // Complete the retried generation as V2 (child of realV1)
    const gensAfterRetry = await db.orm.public.Generation.where({
      userId: userA,
      messageId: run1!.messageId,
    })
      .orderBy((g) => g.createdAt.desc())
      .all();
    const retryGen = gensAfterRetry[0];
    const realV2 = await db.orm.public.Asset.create({
      userId: userA,
      chatId: chatA.id,
      parentId: realV1.id,
      kind: "edit",
      cloudinaryPublicId: `generations/${retryGen.id}`,
      cloudinaryAssetId: `asset_v2_${suffix}`,
      width: 1024,
      height: 1024,
      format: "png",
      bytes: 2048,
      headlineText: null,
    });
    await db.orm.public.Generation.where({
      id: retryGen.id,
      userId: userA,
    }).updateFirst({
      status: "succeeded",
      outputAssetId: realV2.id,
      finishedAt: new Date(),
    });
    await selectVariationForUser(userA, chatA.id, realV2.id);

    // Verify version labels & parent labels
    const chatWithVersions = await getChatForUser(userA, chatA.id);
    const v1View = chatWithVersions?.variations.find((v) => v.id === realV1.id);
    const v2View = chatWithVersions?.variations.find((v) => v.id === realV2.id);
    check(
      "V1 version label is V1 · Original",
      v1View?.versionLabel === "V1 · Original" &&
        v1View?.parentVersionLabel === undefined
    );
    check(
      "V2 version label is V2 · Edit from V1",
      v2View?.versionLabel === "V2 · Edit" &&
        v2View?.parentVersionLabel === "from V1"
    );

    // Branch from older version V1 with background action
    await selectVariationForUser(userA, chatA.id, realV1.id);
    const branchRun = await sendPromptForUser(
      userA,
      chatA.id,
      "white marble and soft flowers",
      { mode: "background", requestId: randomUUID() }
    );
    const branchGens = await db.orm.public.Generation.where({
      userId: userA,
      messageId: branchRun!.messageId,
    }).all();
    check(
      "branching from older version uses V1 as sourceAssetId",
      branchGens.length === 1 &&
        branchGens[0].action === "background" &&
        branchGens[0].sourceAssetId === realV1.id
    );
  } finally {
    await db.orm.public.User.where({ id: userA }).deleteAndCount();
    await db.orm.public.User.where({ id: userB }).deleteAndCount();
  }

  if (failures > 0) {
    console.error(`\n${failures} check(s) failed.`);
    process.exit(1);
  }
  console.log("\nAll edit checks passed.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
