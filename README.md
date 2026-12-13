[![Fintech API Automation CI](https://github.com/alisher-sdet/api-automation-playwright-ai/actions/workflows/api-tests.yml/badge.svg)](https://github.com/alisher-sdet/api-automation-playwright-ai/actions/workflows/api-tests.yml)

# Fintech API Automation Framework (Playwright + TypeScript + Zero-Cloud AI Triage)

Enterprise-ready API test automation framework simulating Uzbekistan interbank P2P transfers (**Uzcard / Humo**) with **PCI-DSS/PII DLP sanitization**, strict **Zod 4 contract validation**, and offline root-cause analysis powered by a local LLM (`ai-test-failure-analyzer`).

## Key Architectural Highlights

- **Zero-Leak DLP Sanitizer (`src/utils/sanitizer.ts`):** Recursively redacts card PANs (`860012******9012`), 14-digit PINFLs, and Bearer tokens from HTTP payloads, headers, and stack traces before persisting failure dumps or Allure attachments.
- **Strict Runtime Contract Testing (`src/schemas/`):** Validates every API response against **Zod 4** schemas to catch backend contract drift (missing fields, type mismatches) immediately.
- **Self-Contained Fintech Mock Gateway (`mock-service/`):** Express 5 service modeling P2P transfers in tiyins, cross-system commission calculation (0% intra-system, 0.5% Uzcard ↔ Humo), KYC PINFL checks, `Idempotency-Key` replay protection, and controlled fault injection (`x-mock-scenario`).
- **Local AI Failure Triage:** Exports DLP-sanitized failure artifacts to `artifacts/failures/` for offline diagnosis without sending sensitive banking data to external cloud APIs.

## Tech Stack

- **Runtime & Language:** Node.js 24 LTS, TypeScript 7.0 (ESM, `strict: true`)
- **Test Runner & HTTP Client:** Playwright Test (`@playwright/test`)
- **Contract Validation:** Zod 4
- **Mock Server:** Express 5 + `tsx`
- **Reporting & Triage:** Allure Report + Local AI Failure Analyzer (Ollama)

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Verify TypeScript strict types
npm run typecheck

# 3. Run stable Smoke & Regression suites (auto-starts local mock server)
npx playwright test tests/smoke tests/regression

# 4. Run AI Demo suite (triggers contract drift & 502 outage, saves DLP-sanitized dumps)
npm run test:ai-demo

# 5. Analyze failure artifacts locally
npm run ai:analyze
```

## Project Structure

```text
├── mock-service/src/server.ts      # Express 5 P2P gateway mock with fault injection
├── src/
│   ├── clients/p2p.client.ts       # Typed APIRequestContext wrapper with traffic capture
│   ├── fixtures/api.fixture.ts     # State isolation & DLP-sanitized failure dump exporter
│   ├── schemas/transfer.schema.ts  # Zod 4 runtime API contracts
│   └── utils/sanitizer.ts          # Recursive PCI-DSS / PII / Token DLP masker
├── tests/
│   ├── smoke/                      # Healthcheck & core contract tests (@smoke)
│   ├── regression/                 # Idempotency, KYC PINFL, balance & auth (@regression)
│   └── ai-demo/                    # Controlled failures for local AI triage (@ai-demo)
└── .github/workflows/api-tests.yml # GitHub Actions CI pipeline
```
