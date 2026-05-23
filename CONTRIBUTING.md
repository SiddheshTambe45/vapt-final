# Contributing to VAPT Automation Pipeline

Thank you for your interest in contributing! This document explains how to set up your environment, understand the codebase, and submit good contributions.

---

## Table of Contents

- [Project Overview](#project-overview)
- [Prerequisites](#prerequisites)
- [Local Setup](#local-setup)
- [Project Structure](#project-structure)
- [How the Pipeline Works](#how-the-pipeline-works)
- [Making Contributions](#making-contributions)
- [Coding Standards](#coding-standards)
- [Submitting a Pull Request](#submitting-a-pull-request)

---

## Project Overview

This is a **VAPT (Vulnerability Assessment and Penetration Testing) Automation Pipeline** built on Next.js. It integrates:

- **SAST** via SonarCloud — static code analysis triggered on every push
- **DAST** via OWASP ZAP — dynamic scanning of the running application in Docker
- **GitHub OAuth** via NextAuth — authentication tied to the user's GitHub identity
- **MongoDB** — storing scan results and repository configurations

---

## Prerequisites

Make sure you have the following installed before contributing:

| Tool | Version | Purpose |
|------|---------|---------|
| Node.js | 18+ | Runtime for Next.js |
| Docker Desktop | Latest | Running the app and ZAP containers |
| Git | Any | Version control |
| ngrok | Any | Exposing local server for webhook testing |
| MongoDB | Atlas or local | Storing scan results |

---

## Local Setup

1. **Clone the repository**

```bash
git clone https://github.com/<your-org>/<repo-name>.git
cd <repo-name>
```

2. **Install dependencies**

```bash
npm install
```

3. **Set up environment variables**

Create a `.env.local` file in the root directory:

```env
# GitHub OAuth (from GitHub Developer Settings)
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret

# NextAuth
NEXTAUTH_SECRET=your_random_secret_string
NEXTAUTH_URL=http://localhost:3000

# MongoDB
MONGODB_URI=your_mongodb_connection_string

# SonarCloud (optional for SAST)
SONAR_TOKEN=your_sonarcloud_token
```

4. **Run the development server**

```bash
npm run dev
```

5. **Start the ngrok tunnel** (required for GitHub webhooks to reach your local machine)

```bash
ngrok http 3000 --domain=infinite-overly-bug.ngrok-free.app
```

6. **Create the Docker network** (required before running containers)

```bash
docker network create zap-net
```

---

## Project Structure

```
vapt-final/
├── app/
│   ├── (auth)/              # Login and register pages
│   │   ├── login/
│   │   └── register/
│   ├── (public)/            # Publicly accessible pages
│   │   ├── about/           # Project info page
│   │   └── flowchart/       # Pipeline flowchart visualization
│   ├── (root)/              # Authenticated app pages
│   │   ├── configure/       # SonarCloud & repo configuration
│   │   ├── dashboard/       # User dashboard
│   │   └── results/         # Scan results (list + detail view)
│   └── api/
│       ├── auth/            # NextAuth GitHub OAuth handler
│       ├── docker/          # Docker response endpoint
│       ├── repos/           # GitHub repo listing
│       ├── results/         # Scan result CRUD
│       ├── sonarcloud/      # SonarCloud configuration
│       └── webhook/         # GitHub webhook receiver
├── lib/
│   ├── attack/
│   │   ├── zapApi.js        # OWASP ZAP scan logic (spider + active scan)
│   │   └── getAttackPathsFromUrls.js
│   ├── browser/
│   │   └── puppeteerBrowser.js  # Puppeteer proxy setup for ZAP
│   ├── docker/
│   │   ├── dockerAppSetup.js    # Spins up the target app container
│   │   └── dockerZapSetup.js    # Spins up the OWASP ZAP container
│   ├── koyeb/
│   │   └── deployToKoyeb.js     # (Optional) cloud deployment
│   └── mongodb.js           # MongoDB connection helper
├── models/
│   ├── user.js              # User schema (GitHub identity)
│   ├── repo.js              # Repository schema
│   ├── sonarProject.js      # SonarCloud project schema
│   └── index.js
├── styles/
│   └── globals.css
├── next.config.mjs
├── package.json
└── README.md
```

---

## How the Pipeline Works

Understanding the flow will help you contribute meaningful changes:

```
GitHub Push
    │
    ▼
Webhook received at /api/webhook
    │
    ▼
Docker: Clone & build the target repo in a container (port 4000)
    │
    ▼
Poll until app is healthy at localhost:4000
    │
    ▼
Puppeteer starts (with ZAP as proxy)
    │
    ▼
Docker: Start OWASP ZAP container (port 8080)
    │
    ▼
ZAP Spider → Active Scan → Collect alerts
    │
    ▼
Results saved to MongoDB
    │
    ▼
Viewable in dashboard at /results
```

---

## Making Contributions

Here are some meaningful areas where contributions are welcome:

### Bug Fixes
- Look for `// TODO` or `// FIXME` comments in the codebase
- Improve error handling in `dockerAppSetup.js` (currently only logs errors, doesn't retry)
- The ZAP API polling in `zapApi.js` can sometimes timeout — a smarter backoff strategy would help

### Features
- **Export to PDF**: The results page has a JSON download; a PDF export would be valuable
- **Severity filter**: Allow filtering results by risk level (High / Medium / Low / Informational)
- **Email notifications**: Notify the repo owner when a scan completes
- **Re-scan button**: Trigger a new scan from the results page without a new git push

### Documentation
- Add JSDoc comments to functions in `lib/`
- Add inline comments explaining the ZAP API calls in `zapApi.js`
- Improve the flowchart page to match the actual pipeline stages

### Tests
- Unit tests for the ZAP API utility functions
- Integration tests for the webhook handler
- Mock Docker calls to enable testing without Docker Desktop

---

## Coding Standards

- Use **ES modules** (`import`/`export`) throughout — no CommonJS `require()`
- Follow the existing Next.js App Router conventions (route handlers in `app/api/`)
- Keep server-side logic in `lib/` — pages in `app/` should stay thin
- Add `"use client"` directive to any component using React hooks
- Add `"use server"` directive to server actions
- Use **Tailwind CSS** for all styling — avoid inline styles
- Prefer `async/await` over `.then()` chains

---

## Submitting a Pull Request

1. Fork the repository and create a branch from `main`:

```bash
git checkout -b feat/your-feature-name
```

2. Make your changes and commit with a clear message:

```bash
git commit -m "feat: add severity filter to results page"
```

Commit message prefixes: `feat:`, `fix:`, `docs:`, `refactor:`, `test:`, `chore:`

3. Push to your fork:

```bash
git push origin feat/your-feature-name
```

4. Open a Pull Request against `main` and fill in the PR template.

5. Ensure your PR:
   - Describes what changed and why
   - Mentions any related issues (e.g., `Closes #12`)
   - Does not commit `.env` files or secrets

---

## Questions?

Open an issue or start a discussion in the repository. Happy to help!
