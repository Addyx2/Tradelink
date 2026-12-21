# Tradelink

Tradelink is a production-oriented product foundation for Giants.earth focused on three core workflows:

- telemetric tracking for shipments
- eBDL document orchestration
- EUDR compliance at batch level

## Demo scope

The current MVP includes:

- executive dashboard
- shipment list and shipment detail views
- telemetry timeline and risk summaries
- batch traceability and compliance states
- eBDL document center
- supplier trust and incident overview
- role-aware Tradelink Copilot scaffold

## User roles

Tradelink is being shaped around these production roles, and the demo now supports dynamic role-based views for each booked-in user:

- `Trade Officer (Compliance)` — reviews EUDR evidence, due diligence, and release readiness
- `Trade Officer (Inspection)` — handles batch inspection, quality verification, and incident escalation
- `Trademaster` — oversees operations, shipment execution, approvals, and control-tower visibility
- `Supplier` — contributes batch provenance and supporting evidence
- `Client` — views shipment progress, readiness, and approved documents

## Sign-in and access

Accounts are by invitation and use an email and password.

- **First account:** set `SETUP_CODE`, open `/setup`, and create the first Trademaster. The page closes once a Trademaster has a password.
- **Everyone else:** a Trademaster invites people at `/team` and sends them the one-time link. The same page resets passwords and removes access.
- **Partners:** each supplier and client has its own organization. At `/team`, link a supplier record to the organization that signs in as it, and choose which client organization sees each shipment. An unlinked partner sees no records.

For developers:

- Pages and server actions call `requireRole(roleAccess.x)`. API routes use `withRole(roleAccess.x, handler)`. Both are in `lib/auth.ts`.
- Every query for trade data must include a filter from `lib/access.ts`, such as `batchScope(user)`.
- `middleware.ts` keeps signed-out visitors off all routes except its `PUBLIC_PATHS`.
- The session cookie only identifies the user. Role, organization and access are read from the database on each request, so changes apply at once.

## Current architecture

- `app/` for the Next.js application and route handlers
- `app/api/` for backend API endpoints
- `lib/data.ts` for the demo data that the seed script loads
- `lib/queries.ts` for shared async domain query functions
- `lib/mappers.ts` for Prisma-to-UI mapping
- `prisma/schema.prisma` for the production data model
- `prisma/seed.ts` for demo seed data
- `auth.ts` for Auth.js configuration
- `lib/auth.ts` for server-side session and role resolution
- `lib/access.ts` for route access rules
- `types/next-auth.d.ts` for session typing

## Recommended next steps toward production

1. Email invite and reset links automatically, or add SSO
2. Connect PostgreSQL and run Prisma migrations
4. Add map visualization and live telemetry ingestion
5. Add alert delivery via email, SMS, or in-app notifications

## EUDR compliance structures

Tradelink models Regulation (EU) 2023/1115 (EUDR) alongside the batch-level compliance status. The structures live in `prisma/schema.prisma` and are surfaced at `/eudr` and `GET /api/eudr`:

- `EudrOperatorProfile` — the organization's EUDR role, EORI and EU Information System registration, and the date the regulation applies to it
- `CountryRiskBenchmark` — Article 29 country (or regional) risk levels
- `ProductionPlot` and `BatchPlot` — plot geolocation as GeoJSON (point or polygon), the 31 Dec 2020 deforestation-free check, and legality, linked to suppliers and batches
- `DueDiligenceStatement` and `DdsBatch` — Annex II statements with HS code, quantity, reference and verification numbers, upstream references, and amendment history
- `EudrRiskAssessment` and `RiskMitigationMeasure` — Article 10 risk assessments and Article 11 mitigation
- `ComplianceEvidence` — documents tied to a batch, plot or supplier
- `Batch.eudrCommodity` / `hsCode` / `netMassKg` — whether a batch is in EUDR scope (null commodity means out of scope)

Suppliers only see the EUDR records linked to their own batches.

## Records, evidence and release

People can enter suppliers, batches, plots, bills of lading and shipments. A trade then moves through these steps:

1. The supplier or staff add plots and upload evidence to a batch.
2. A compliance officer reviews the evidence, records plot checks, the risk assessment and the due diligence statement.
3. The batch page shows a release checklist (`lib/workflow/checklist.ts`). Compliance can approve once every item passes.
4. A trademaster releases the shipment when all its batches are approved and its bill of lading has a file. Releasing issues the bill, shows it to the client, and locks the batches.

Changing anything an approval relied on sends the batch back to review. Changing a released batch means withdrawing the release first. The checklist runs again at release, so evidence that expired after approval blocks it.

- `lib/workflow/permissions.ts` lists which roles may make each change.
- `lib/workflow/files.ts` stores uploads in Postgres, up to 25 MB each. It is the only file to change to move them to R2 or S3.
- `AuditLog` records every change made through these workflows in the same transaction as the change. A database trigger blocks edits and deletes. Team and sign-in changes are not in it yet.
- Tradelink does not file statements with the EU Information System. File them there, then record the reference and verification numbers.

`npm test` skips the database tests. To run them against a migrated local database: `RUN_DB_TESTS=1 npm test`.

## Copilot

Tradelink now includes a role-aware Copilot scaffold:

- `Trademaster` copilot for cross-network operational summaries
- `Trade Officer (Compliance)` copilot for EUDR and release-readiness guidance
- `Trade Officer (Inspection)` copilot for anomaly triage and inspection actions
- `Supplier` copilot for submission and evidence completion help
- `Client` copilot for shipment and approved document visibility

Current implementation notes:

- UI route: `app/copilot/page.tsx`
- API route: `app/api/copilot/route.ts`
- current responses are scaffolded and role-safe by design
- future LLM integration should enforce strict role-based data boundaries and audit logging

## Deployment

Tradelink runs on Vercel with a Neon PostgreSQL database. See `DEPLOYMENT.md` for setup and for how schema changes reach production.

## Environment setup

Copy `.env.template` to `.env` locally and fill in the real values for your environment.

## Run locally

```bash
npm ci
cp .env.template .env
npm run prisma:migrate
npm run prisma:seed
npm run dev
```

The app reads everything from the database and needs one to run.

To sign in to the demo accounts locally, seed with `SEED_DEMO_PASSWORD=<password> npm run prisma:seed`. Without it they have no password.

## Checks

CI runs these on every pull request:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Planned API endpoints

- `GET /api`
- `GET /api/shipments`
- `GET /api/shipments/:id`
- `GET /api/batches`
- `GET /api/eudr`
- `GET /api/documents`
- `GET /api/suppliers`
- `POST /api/copilot`

## Deployment files

- `vercel.json`
- `.env.template`
- `DEPLOYMENT.md`

## GitHub publishing

To publish this as a new GitHub project after local verification:

```bash
git init
git add .
git commit -m "Initial Tradelink platform scaffold"
```

Then create a new empty GitHub repository and connect it:

```bash
git remote add origin <your-github-repo-url>
git branch -M main
git push -u origin main
```

If you want me to help perform the git steps from this workspace, I can do that next, but pushing will require your GitHub repo URL and approval for git/network operations.
