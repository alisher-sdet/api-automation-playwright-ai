[![Fintech API Automation CI](https://github.com/alisher-sdet/api-automation-playwright-ai/actions/workflows/ci-api-playwright.yml/badge.svg)](https://github.com/alisher-sdet/api-automation-playwright-ai/actions/workflows/ci-api-playwright.yml)

# Fintech API Automation Framework (Playwright + TypeScript 7 + Zero-Egress AI Triage)

Enterprise-ready API test automation framework simulating Uzbekistan interbank P2P transfers (**Uzcard / Humo**) with **PCI-DSS/PII DLP sanitization**, strict **Zod 4 contract validation**, **Allure Report**, **Zero-Leak Telegram alerting**, and offline root-cause analysis powered by [`ai-test-failure-analyzer`](https://github.com/alisher-sdet/ai-test-failure-analyzer) (local **Ollama**).

## Key Architectural Highlights

- **Zero-Leak DLP Sanitizer (`src/utils/sanitizer.ts`):** Recursively redacts card PANs (`860012******9012`), 14-digit PINFLs, and Bearer tokens from HTTP payloads, headers, and stack traces before persisting failure dumps or Allure attachments.
- **Strict Runtime Contract Testing (`src/schemas/`):** Validates every API response against **Zod 4.6** schemas to catch backend contract drift (missing fields, type mismatches) immediately.
- **Self-Contained Fintech Mock Gateway (`mock-service/`):** Express 5.3 service modeling P2P transfers in tiyins, cross-system commission calculation (0% intra-system, 0.5% Uzcard ↔ Humo), KYC PINFL checks, `Idempotency-Key` replay protection, and controlled fault injection (`x-mock-scenario`).
- **Isolated CI & Local AI Triage:** Executes on a dedicated self-hosted **macOS Apple Silicon (`ARM64`)** runner (`gh-runner-mac-api`) and exports DLP-sanitized failure artifacts to `artifacts/failures/` for offline diagnosis via [`ai-test-failure-analyzer`](https://github.com/alisher-sdet/ai-test-failure-analyzer) (`qwen2.5-coder:latest`), publishing structured verdicts to `$GITHUB_STEP_SUMMARY` and Telegram without raw dumps.

## Tech Stack

- **Runtime & Language:** Node.js 24 LTS, TypeScript 7.0 (ESM, `strict: true`)
- **Test Runner & HTTP Client:** Playwright Test 1.65 (`@playwright/test`)
- **Contract Validation:** Zod 4.6
- **Mock Server:** Express 5.3 + `tsx`
- **CI/CD & Triage:** GitHub Actions (Self-Hosted `macOS ARM64` Runner `gh-runner-mac-api`) + Allure Report + [`ai-test-failure-analyzer`](https://github.com/alisher-sdet/ai-test-failure-analyzer) (Ollama) + Telegram Bot API

## Quick Start

```bash
# 1. Install dependencies (Node.js 24 LTS)
nvm use 24.23.0
npm ci

# 2. Verify TypeScript strict types
npm run typecheck

# 3. Run stable Smoke & Regression suites (auto-starts local mock server)
npx playwright test tests/smoke tests/regression

# 4. Run AI Demo suite (triggers contract drift & 502 outage, saves DLP-sanitized dumps)
npm run test:ai-demo

# 5. Analyze failure artifacts locally via Zero-Egress CLI
npm run ai:analyze
```

## Project Structure

```text
api-automation-playwright-ai/
├── mock-service/src/server.ts            # Express 5.3 P2P gateway mock with fault injection
├── src/
│   ├── clients/p2p.client.ts             # Typed APIRequestContext wrapper with traffic capture
│   ├── fixtures/api.fixture.ts           # State isolation & DLP-sanitized failure dump exporter
│   ├── schemas/transfer.schema.ts        # Zod 4.6 runtime API contracts
│   └── utils/sanitizer.ts                # Recursive PCI-DSS / PII / Token DLP masker
├── tests/
│   ├── smoke/                            # Healthcheck & core contract tests (@smoke)
│   ├── regression/                       # Idempotency, KYC PINFL, balance & auth (@regression)
│   └── ai-demo/                          # Controlled failures for local AI triage (@ai-demo)
├── docs/                                 # Local operational runbook (excluded via .gitignore)
└── .github/workflows/
    └── ci-api-playwright.yml             # Self-Hosted macOS ARM64 CI pipeline + Ollama + Telegram
```
