import axios from "axios";

const ZAP_API_URL = "http://localhost:8080";

/**
 * Polls the OWASP ZAP REST API until ZAP is ready to accept commands.
 *
 * ZAP takes several seconds to start inside its Docker container. Sending API
 * calls before it is ready results in ECONNREFUSED errors. This utility waits
 * with exponential backoff until ZAP responds successfully or the timeout is
 * reached.
 *
 * @param {object} options
 * @param {string} [options.zapUrl] - Base URL of the ZAP API. Defaults to http://localhost:8080
 * @param {number} [options.timeout] - Max total wait time in ms. Default: 60000 (60s)
 * @param {number} [options.initialInterval] - First poll interval in ms. Default: 2000
 * @param {number} [options.maxInterval] - Maximum poll interval in ms. Default: 10000
 * @returns {Promise<string>} Resolves with the ZAP version string when ready
 * @throws {Error} If ZAP does not become ready within the timeout
 *
 * @example
 * import { waitForZapReady } from "@/lib/attack/zapReadiness";
 *
 * await waitForZapReady({ timeout: 90000 });
 * console.log("ZAP is ready, starting scan...");
 */
export async function waitForZapReady({
  zapUrl = ZAP_API_URL,
  timeout = 60000,
  initialInterval = 2000,
  maxInterval = 10000,
} = {}) {
  const start = Date.now();
  let interval = initialInterval;
  let attempt = 0;

  while (Date.now() - start < timeout) {
    attempt++;
    try {
      const res = await axios.get(`${zapUrl}/JSON/core/view/version/`, {
        timeout: 3000,
      });

      if (res.data?.version) {
        const elapsed = ((Date.now() - start) / 1000).toFixed(1);
        console.log(
          `✅ ZAP is ready (version ${res.data.version}) after ${elapsed}s and ${attempt} attempt(s).`
        );
        return res.data.version;
      }
    } catch {
      console.log(
        `⏳ ZAP not ready yet (attempt ${attempt}), retrying in ${interval / 1000}s...`
      );
    }

    await sleep(interval);

    // Exponential backoff: double the interval up to maxInterval
    interval = Math.min(interval * 2, maxInterval);
  }

  throw new Error(
    `❌ ZAP did not become ready within ${timeout / 1000}s (${attempt} attempts). ` +
      `Check that the container "${process.env.ZAP_CONTAINER_NAME || "owasp-zap-container-1"}" is running: docker ps`
  );
}

/**
 * Polls ZAP's active scan progress until it reaches 100%.
 *
 * @param {string|number} scanId - The scan ID returned by ZAP when the active scan was started
 * @param {object} options
 * @param {string} [options.zapUrl] - Base URL of the ZAP API
 * @param {number} [options.pollInterval] - How often to poll in ms. Default: 5000
 * @param {number} [options.timeout] - Max wait time in ms. Default: 600000 (10 min)
 * @returns {Promise<void>} Resolves when scan reaches 100%
 * @throws {Error} If scan does not complete within timeout
 *
 * @example
 * const { data } = await axios.get(`${ZAP_API_URL}/JSON/ascan/action/scan/?url=${targetUrl}`);
 * const scanId = data.scan;
 * await waitForActiveScanComplete(scanId);
 */
export async function waitForActiveScanComplete(
  scanId,
  { zapUrl = ZAP_API_URL, pollInterval = 5000, timeout = 600000 } = {}
) {
  const start = Date.now();

  while (Date.now() - start < timeout) {
    const res = await axios.get(
      `${zapUrl}/JSON/ascan/view/status/?scanId=${scanId}`
    );
    const progress = parseInt(res.data.status, 10);

    console.log(`🔍 Active scan progress: ${progress}%`);

    if (progress >= 100) {
      const elapsed = ((Date.now() - start) / 1000).toFixed(1);
      console.log(`✅ Active scan complete after ${elapsed}s.`);
      return;
    }

    await sleep(pollInterval);
  }

  throw new Error(
    `❌ Active scan (ID: ${scanId}) did not complete within ${timeout / 1000}s.`
  );
}

/**
 * Returns a promise that resolves after the given number of milliseconds.
 * @param {number} ms
 */
function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
