import crypto from "crypto";

/**
 * Verifies the HMAC-SHA256 signature on an incoming GitHub webhook request.
 *
 * GitHub signs every webhook payload using the secret you configured when
 * creating the webhook. It sends the signature in the X-Hub-Signature-256
 * header as "sha256=<hex_digest>".
 *
 * This function should be called at the top of the /api/webhook route handler
 * before processing any payload. If verification fails, return HTTP 403.
 *
 * @param {Request} req - The incoming Next.js App Router Request object
 * @returns {Promise<{ valid: boolean; body: string }>}
 *   valid: whether the signature matched
 *   body:  the raw request body text (already consumed, so we return it here)
 *
 * @example
 * // In app/api/webhook/route.js:
 * import { verifyGitHubWebhook } from "@/lib/webhook/verifySignature";
 *
 * export async function POST(req) {
 *   const { valid, body } = await verifyGitHubWebhook(req);
 *   if (!valid) {
 *     return new Response("Forbidden: invalid webhook signature", { status: 403 });
 *   }
 *   const payload = JSON.parse(body);
 *   // ... rest of handler
 * }
 */
export async function verifyGitHubWebhook(req) {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;

  if (!secret) {
    throw new Error(
      "GITHUB_WEBHOOK_SECRET is not set. " +
        "Add it to your .env.local file and to the webhook configuration on GitHub."
    );
  }

  const signature = req.headers.get("x-hub-signature-256");

  if (!signature) {
    console.warn("⚠️  Webhook received without X-Hub-Signature-256 header.");
    return { valid: false, body: "" };
  }

  // Read the raw body — this consumes the stream, so we return it for the caller
  const body = await req.text();

  const expectedSignature =
    "sha256=" +
    crypto.createHmac("sha256", secret).update(body, "utf8").digest("hex");

  // Use timingSafeEqual to prevent timing attacks
  const sigBuffer = Buffer.from(signature);
  const expectedBuffer = Buffer.from(expectedSignature);

  if (sigBuffer.length !== expectedBuffer.length) {
    console.error("❌ Webhook signature length mismatch.");
    return { valid: false, body };
  }

  const valid = crypto.timingSafeEqual(sigBuffer, expectedBuffer);

  if (!valid) {
    console.error("❌ Webhook signature verification failed.");
  } else {
    console.log("✅ Webhook signature verified.");
  }

  return { valid, body };
}
