# Tradelink Deployment Guide

This guide is tailored for the recommended Tradelink stack:

- **Vercel** for the Next.js application
- **Neon** for PostgreSQL, connected through the Vercel integration
- optional **Cloudflare R2** or **AWS S3** for document storage later

## 1. Create the GitHub repository

Create a new empty GitHub repository, then push the project:

```bash
git init
git add .
git commit -m "Initial Tradelink platform scaffold"
git remote add origin <your-github-repo-url>
git branch -M main
git push -u origin main
```

## 2. Provision PostgreSQL

Connect a Neon database to the Vercel project under **Storage**. The integration sets `DATABASE_URL` (pooled, used by the app) and `DATABASE_URL_UNPOOLED` (direct, used for migrations).

## 3. Configure Vercel

1. Import the GitHub repository into Vercel
2. Set the framework to Next.js if prompted
3. Add the required environment variables

### Required environment variables

```env
DATABASE_URL=
DATABASE_URL_UNPOOLED=
AUTH_SECRET=
SETUP_CODE=
NEXT_PUBLIC_APP_NAME=Tradelink
```

### Production values

- `DATABASE_URL` and `DATABASE_URL_UNPOOLED` → set by the Neon integration
- `AUTH_SECRET` → long random production secret. Every page fails without it. Changing it signs everyone out
- `SETUP_CODE` → at least 16 random characters. Open `/setup` with it once to create the first Trademaster, then delete it

## 4. Database migrations

Never run `prisma db push` against a shared database. It can drop tables without a record of the change.

To change the schema:

1. Edit `prisma/schema.prisma`.
2. Run `npx prisma migrate dev --name <what_changed>` against a local PostgreSQL.
3. Commit the new folder in `prisma/migrations`. CI fails if the migrations and the schema differ.

`npm run vercel-build` builds the app and then runs `scripts/migrate-deploy.mjs`:

- **Production** applies pending migrations. If one fails, the deploy fails and the previous version stays live.
- **Preview** never changes the schema, because Preview and Production share one database. A preview that needs new tables will show an error page until those migrations reach production. After giving previews their own database, set `PREVIEW_DATABASE_IS_ISOLATED=true` for Preview only.

Migrations run while the previous version is still live, so keep them additive. Remove a column only in a later deploy, after no code uses it.

The production database was first created with `prisma db push`. On the first deploy, the script compares it with the snapshots in `prisma/baseline` and records the migrations it already contains. If it matches none, the deploy stops without changing anything and prints the difference. Do not add snapshots for new migrations. The folder can be deleted once production has recorded both.

`npm run prisma:seed` erases all data and loads demo records, so it refuses to run against a remote database.

## 5. Deploy application

Once GitHub is connected, Vercel can deploy automatically from your default branch.

Recommended branch setup:

- `main` → production
- feature branches → Vercel preview deployments

## 6. Verify critical routes

After deploy, verify:

- `/`
- `/shipments`
- `/batches`
- `/documents`
- `/suppliers`
- `/copilot`
- `/sign-in`
- `/api`
- `/api/copilot`

## 7. Recommended next production steps

1. Email invite and reset links automatically, or add SSO
2. Move uploads from Postgres to object storage once they outgrow the database
3. Extend the audit log to team changes, sign-ins and copilot responses
4. Give preview deployments a separate database
5. Add monitoring and alerting

## Notes

- Vercel is ideal for the app layer
- For heavy telemetry ingestion, consider a dedicated worker/service layer as Tradelink grows
