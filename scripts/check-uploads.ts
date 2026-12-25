import "dotenv/config";
import {
  UploadVerificationError,
  cloudinary,
  createUploadTicket,
  verifyUploadForUser,
} from "../lib/cloudinary";
import type { UploadTicket } from "../lib/uploads";

const PNG_BASE64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=";
const PNG_BYTES = new Uint8Array(Buffer.from(PNG_BASE64, "base64"));
const FETCH_TIMEOUT_MS = 30_000;
const CLEANUP_TIMEOUT_MS = 15_000;

let failures = 0;

function withTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
  label: string
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out.`)),
      timeoutMs
    );
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      }
    );
  });
}

async function fetchWithTimeout(
  input: string,
  init?: RequestInit
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function check(name: string, passed: boolean, detail?: string) {
  const suffix = detail ? ` (${detail})` : "";
  if (passed) {
    console.log(`PASS ${name}${suffix}`);
  } else {
    failures += 1;
    console.error(`FAIL ${name}${suffix}`);
  }
}

function buildUploadForm(ticket: UploadTicket) {
  const form = new FormData();
  form.append(
    "file",
    new Blob([PNG_BYTES], { type: "image/png" }),
    "check-upload.png"
  );
  form.append("api_key", ticket.apiKey);
  form.append("timestamp", String(ticket.timestamp));
  form.append("signature", ticket.signature);
  form.append("public_id", ticket.publicId);
  form.append("asset_folder", ticket.assetFolder);
  form.append("type", ticket.type);
  form.append("allowed_formats", ticket.allowedFormats);
  return form;
}

async function main() {
  const suffix = Date.now().toString(36);
  const userA = `check_upload_a_${suffix}`;
  const userB = `check_upload_b_${suffix}`;

  const ticketA = createUploadTicket(userA);
  let uploadedPublicId: string | null = null;

  try {
    const uploadResponse = await fetchWithTimeout(ticketA.uploadUrl, {
      method: "POST",
      body: buildUploadForm(ticketA),
    });
    if (uploadResponse.ok) {
      uploadedPublicId = ticketA.publicId;
    }
    const uploaded = (await uploadResponse.json()) as {
      public_id?: string;
      asset_id?: string;
      type?: string;
      asset_folder?: string;
      error?: { message?: string };
    };

    check(
      "signed browser upload succeeds",
      uploadResponse.ok,
      uploadResponse.ok ? undefined : `HTTP ${uploadResponse.status}`
    );
    if (!uploadResponse.ok || !uploaded.public_id || !uploaded.asset_id) {
      console.error(
        `Upload error: ${uploaded.error?.message ?? "missing upload ids"}`
      );
      return;
    }
    uploadedPublicId = uploaded.public_id;

    check(
      "upload lands as an authenticated image in the user's folder",
      uploaded.public_id === ticketA.publicId &&
        uploaded.type === "authenticated" &&
        uploaded.asset_folder === ticketA.assetFolder,
      `public_id=${uploaded.public_id}`
    );

    const verified = await verifyUploadForUser(userA, {
      publicId: uploaded.public_id,
      assetId: uploaded.asset_id,
    });
    check(
      "verification returns canonical metadata and a signed URL",
      verified.publicId === uploaded.public_id &&
        verified.url.includes("/image/authenticated/s--"),
      `signed URL generated`
    );

    const signedResponse = await fetchWithTimeout(verified.url);
    check(
      "signed URL delivers the image",
      signedResponse.ok &&
        (signedResponse.headers.get("content-type") ?? "").startsWith("image/"),
      `HTTP ${signedResponse.status} ${signedResponse.headers.get("content-type") ?? ""}`.trim()
    );

    const unsignedUrl = `https://res.cloudinary.com/${ticketA.cloudName}/image/authenticated/${uploaded.public_id}.${verified.format}`;
    const unsignedResponse = await fetchWithTimeout(unsignedUrl);
    const unsignedError = unsignedResponse.headers.get("x-cld-error");
    check(
      "unsigned request is refused",
      !unsignedResponse.ok,
      `HTTP ${unsignedResponse.status}${unsignedError ? ` ${unsignedError}` : ""}`
    );

    const unsignedTransformedUrl = `https://res.cloudinary.com/${ticketA.cloudName}/image/authenticated/c_fill,h_64,w_64/${uploaded.public_id}.${verified.format}`;
    const unsignedTransformedResponse = await fetchWithTimeout(
      unsignedTransformedUrl
    );
    check(
      "unsigned transformation request is refused",
      !unsignedTransformedResponse.ok,
      `HTTP ${unsignedTransformedResponse.status}`
    );

    let otherUserRefused = false;
    let otherUserMessage = "";
    try {
      await verifyUploadForUser(userB, {
        publicId: uploaded.public_id,
        assetId: uploaded.asset_id,
      });
    } catch (error) {
      otherUserRefused = error instanceof UploadVerificationError;
      otherUserMessage =
        error instanceof Error ? error.message : "unexpected error";
    }
    check(
      "another user cannot verify or sign this upload",
      otherUserRefused,
      otherUserMessage
    );

    const ticketB = createUploadTicket(userB);
    const forgedForm = buildUploadForm(ticketB);
    forgedForm.set("public_id", uploaded.public_id);
    const forgedResponse = await fetchWithTimeout(ticketB.uploadUrl, {
      method: "POST",
      body: forgedForm,
    });
    const forgedBody = (await forgedResponse.json().catch(() => null)) as {
      error?: { message?: string };
    } | null;
    check(
      "another user's signature cannot upload into this user's folder",
      !forgedResponse.ok,
      `HTTP ${forgedResponse.status}${forgedBody?.error?.message ? ` ${forgedBody.error.message}` : ""}`
    );
  } finally {
    if (uploadedPublicId) {
      try {
        const result = await withTimeout(
          cloudinary.uploader.destroy(uploadedPublicId, {
            resource_type: "image",
            type: "authenticated",
            invalidate: true,
          }),
          CLEANUP_TIMEOUT_MS,
          "Cloudinary cleanup"
        );
        console.log(
          `Cleanup: ${result.result === "ok" ? "removed temporary test upload" : `destroy returned ${result.result}`}`
        );
      } catch (error) {
        console.error(
          `Cleanup failed for ${uploadedPublicId}:`,
          error instanceof Error ? error.message : error
        );
      }
    }
  }
}

main()
  .catch((error) => {
    failures += 1;
    console.error(
      "Upload check failed:",
      error instanceof Error ? error.message : error
    );
  })
  .finally(() => {
    if (failures > 0) {
      process.exitCode = 1;
    } else {
      console.log("All upload checks passed.");
    }
  });
