# Architecture Overview

This document describes the system architecture of the VAPT Automation Pipeline — how components fit together, what each part does, and why key design decisions were made.

---

## High-Level Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                        Developer Machine                    │
│                                                             │
│  ┌─────────────┐    ┌──────────────┐    ┌───────────────┐  │
│  │  Next.js    │    │  Docker Net  │    │  OWASP ZAP    │  │
│  │  App        │    │  (zap-net)   │    │  Container    │  │
│  │  :3000      │    │              │    │  :8080        │  │
│  └──────┬──────┘    │  ┌────────┐  │    └───────┬───────┘  │
│         │           │  │Target  │  │            │          │
│         │ ngrok     │  │App     │  │◄───────────┘          │
│         │ tunnel    │  │:4000   │  │  ZAP scans target     │
│         ▼           │  └────────┘  │                       │
│  ┌─────────────┐    └──────────────┘                       │
│  │  Public URL │                                           │
│  │  (ngrok)    │                                           │
│  └──────┬──────┘                                           │
└─────────┼────────────────────────────────────────────────-─┘
          │
          ▼
┌─────────────────┐        ┌──────────────┐
│   GitHub.com    │        │  SonarCloud  │
│                 │        │  (SAST)      │
│  - Repo hosting │        │              │
│  - Webhooks     │        │  - Code scan │
│  - OAuth        │        │  - Dashboard │
└────────┬────────┘        └──────────────┘
         │ webhook push event
         ▼
┌─────────────────┐        ┌──────────────┐
│   /api/webhook  │        │   MongoDB    │
│   (Next.js)     │───────►│   Atlas      │
│                 │        │              │
│  Orchestrates   │        │  - Users     │
│  the pipeline   │        │  - Repos     │
└─────────────────┘        │  - Results   │
                           └──────────────┘
```

---

## Component Breakdown

### 1. Next.js Application (Frontend + API)

The Next.js app serves two roles:

**Frontend** — A React-based dashboard where authenticated users can:
- View their connected GitHub repositories
- Configure SonarCloud integration per repo
- Browse and download past scan results

**API (App Router)** — Server-side route handlers that:
- Handle GitHub OAuth via NextAuth
- Receive GitHub webhook events
- Orchestrate Docker containers for scanning
- Store and retrieve scan results from MongoDB

Key API routes:

| Route | Method | Purpose |
|-------|--------|---------|
| `/api/auth/[...nextauth]` | GET/POST | GitHub OAuth via NextAuth |
| `/api/webhook` | POST | Receives GitHub push events |
| `/api/repos` | GET | Lists user's GitHub repos |
| `/api/results` | GET | Lists all scan results |
| `/api/results/[id]` | GET | Gets a specific scan result |
| `/api/sonarcloud/configure` | POST | Links a repo to SonarCloud |
| `/api/docker/response` | POST | Receives signals from Docker containers |

---

### 2. GitHub Integration

**OAuth (via NextAuth)**
- Users authenticate with their GitHub account
- The GitHub access token is stored encrypted in a JWT session cookie (httpOnly, 30-day expiry)
- The token is also persisted in MongoDB so the app can call the GitHub API on behalf of the user

**Webhooks**
- A webhook is configured on the target repository to POST to `/api/webhook` on every push
- The webhook payload contains: repo name, branch, full repo path (`owner/repo`)
- This payload drives the entire DAST pipeline

---

### 3. Docker Orchestration

The pipeline spins up two Docker containers on the same custom bridge network (`zap-net`), which allows them to communicate by container name.

**Target App Container** (`{repoName}-3`)
- Based on `node:18`
- Clones (or pulls) the repo from GitHub
- Runs `npm install` + `npm run build` + `npm start` on port 4000
- The app is health-checked via polling before the scan begins

**OWASP ZAP Container** (`owasp-zap-container-1`)
- Uses the official `ghcr.io/zaproxy/zaproxy` image
- Runs in daemon mode with the REST API exposed on port 8080
- Proxy port 8081 is used by Puppeteer to route browser traffic through ZAP

Both containers are started with `--rm` so they are automatically removed when stopped.

---

### 4. DAST Scanning Flow (ZAP)

Once both containers are up, the scanning proceeds in stages:

```
1. Spider Scan
   ZAP crawls all links found at the target URL
   → discovers pages, forms, endpoints

2. (Optional) AJAX Spider
   For JavaScript-heavy SPAs, ZAP uses a browser to discover dynamic routes

3. Active Scan
   ZAP attacks each discovered URL with a battery of security tests:
   - SQL Injection
   - Cross-Site Scripting (XSS)
   - Path Traversal
   - CSRF detection
   - Header misconfiguration checks
   - And many more (OWASP Top 10 coverage)

4. Alert Collection
   ZAP's REST API is polled until the scan progress reaches 100%
   All alerts are collected with: URL, path, risk level, description, solution, confidence

5. Result Storage
   Collected alerts are saved to MongoDB via /api/results
```

---

### 5. SAST (SonarCloud)

Static analysis runs separately from the DAST pipeline:
- SonarCloud is connected to the GitHub repo via its GitHub App
- Every push triggers a SonarCloud analysis automatically (no pipeline involvement needed)
- The configure page (`/configure`) links a repo to a SonarCloud project using a project key, organization, and API token

---

### 6. Puppeteer Integration

Puppeteer is launched with the ZAP container as its HTTP proxy (`localhost:8081`). This allows ZAP to passively observe all browser traffic during the scan, building up a richer picture of the application's surface before the active scan begins.

---

### 7. Data Models (MongoDB)

**User**
```js
{
  githubId: String,       // GitHub numeric user ID
  username: String,       // GitHub login handle
  email: String,
  name: String,
  avatarUrl: String,
  accessToken: String,    // GitHub OAuth token (update on each login)
}
```

**Repo**
```js
{
  user: String,           // ref to User.githubId
  installationId: String,
  repoId: String,         // unique GitHub repo ID
  name: String,
  owner: String,
  private: Boolean,
  description: String,
  webhookSet: Boolean,
  sonarProjectId: String,
}
```

**SonarProject**
```js
{
  repoId: String,
  projectKey: String,
  organization: String,
  apiToken: String,       // ⚠️ Should be encrypted at rest
}
```

---

## Security Notes

Several areas have known limitations that are acceptable for a local/dev pipeline but should be addressed before any production deployment:

- The ZAP API runs with `api.disablekey=true` — disable this and add an API key in production
- `accessToken` and `apiToken` are stored in plaintext in MongoDB — encrypt sensitive fields using a library like `mongoose-encryption`
- The Docker `DATABASE_URL` is hardcoded in `dockerAppSetup.js` — move to an environment variable
- The ngrok domain is hardcoded — parameterize this or use a dynamic tunnel

---

## Deployment Considerations

The current setup is designed to run **locally** on a developer's Windows machine with Docker Desktop. For a production deployment:

- Replace `localhost` references in ZAP and Docker setup with proper hostnames
- Use a persistent Docker volume or a remote registry for built images to avoid rebuilding on every scan
- Move the Next.js app to a cloud host (e.g., Vercel, Koyeb — see `lib/koyeb/`) and configure a permanent webhook URL
- Secure all API keys with a secrets manager (e.g., AWS Secrets Manager, GitHub Secrets)
