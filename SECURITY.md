# Security Policy

## Supported Versions

This project is currently in active development. Security fixes are applied to the `main` branch only.

| Version | Supported |
|---------|-----------|
| main    | ✅ Yes    |
| older branches | ❌ No |

---

## Reporting a Vulnerability

If you discover a security vulnerability in this project, please **do not open a public GitHub issue**. Instead, contact the maintainers directly so it can be addressed responsibly before public disclosure.

Please include:
- A description of the vulnerability
- Steps to reproduce it
- The potential impact
- Any suggested fix (optional but appreciated)

---

## Known Security Limitations (Dev Environment)

This pipeline is designed for **local development and security research** use. The following limitations are known and intentional for the dev setup, but must be resolved before any production or public deployment:

### 1. ZAP API Key Disabled

In `lib/docker/dockerZapSetup.js`, the ZAP container is started with:

```
-config api.disablekey=true
```

This disables ZAP's API authentication, meaning **anyone who can reach port 8080 can control the ZAP instance**. This is acceptable on a local machine behind a firewall, but must never be deployed publicly.

**Fix for production:** Remove this flag and generate a strong API key. Pass it via an environment variable and include it in all ZAP API calls as the `apikey` query parameter.

---

### 2. Plaintext Secrets in Database

The `SonarProject` model stores the SonarCloud API token in plaintext in MongoDB. The `User` model stores the GitHub OAuth access token the same way.

**Fix for production:** Encrypt sensitive fields before storage using a library like `mongoose-encryption` or by manually encrypting with `crypto` before saving.

---

### 3. Hardcoded Database Credentials

In `lib/docker/dockerAppSetup.js`, a database connection string containing credentials is hardcoded directly in the Docker command:

```js
`-e DATABASE_URL=postgresql://...`
```

This means the credentials are visible in:
- The process list of the host machine (`ps aux`)
- Docker inspect output
- Any logs that print the full docker command

**Fix:** Pass the connection string via `process.env` and inject it from your `.env` file. Never hardcode credentials.

---

### 4. No Webhook Signature Verification

The `/api/webhook` handler receives push events from GitHub but does not verify the `X-Hub-Signature-256` header. This means any HTTP client could POST to that endpoint and trigger a pipeline run.

**Fix:** Verify the HMAC-SHA256 signature using a shared webhook secret. GitHub provides the signature in the `X-Hub-Signature-256` header. Example:

```js
import crypto from "crypto";

const secret = process.env.GITHUB_WEBHOOK_SECRET;
const sig = req.headers["x-hub-signature-256"];
const body = await req.text();
const expected = "sha256=" + crypto.createHmac("sha256", secret).update(body).digest("hex");

if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) {
  return new Response("Forbidden", { status: 403 });
}
```

---

### 5. ngrok Domain Is Publicly Accessible

While ngrok tunnels require knowing the URL to reach, the endpoint is publicly routable. Combined with the missing webhook signature verification (#4 above), this means the scan pipeline can be triggered by anyone who discovers the ngrok URL.

**Fix:** Implement webhook signature verification (see #4) and consider IP allowlisting to GitHub's webhook IP ranges.

---

### 6. Session Cookie Not Enforcing `Secure` in Development

The NextAuth session cookie is configured with:

```js
secure: process.env.NODE_ENV === "production"
```

This is correct behavior — `Secure` cannot be set over plain HTTP in development. Just ensure `NODE_ENV=production` and that HTTPS is enforced when deploying.

---

## Dependency Security

To check for known vulnerabilities in project dependencies, run:

```bash
npm audit
```

For automated dependency updates, consider enabling **Dependabot** on the repository (`.github/dependabot.yml`).

---

## Docker Image Security

The pipeline uses:
- `node:18` for the target app container — consider pinning to a specific digest for reproducible builds
- `ghcr.io/zaproxy/zaproxy` — always pull the latest to get ZAP's newest scan rules

Scan Docker images for vulnerabilities with:

```bash
docker scout cves node:18
docker scout cves ghcr.io/zaproxy/zaproxy
```
