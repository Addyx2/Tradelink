// Applies Prisma migrations during a Vercel production deploy.
//
// The production database was first created with `prisma db push`, so it has
// tables but no migration history. For those databases this script compares the
// live schema with the snapshots in prisma/baseline and records the migrations
// that are already in place. It never drops or rewrites anything itself: if the
// live schema matches no snapshot, the deploy stops before any change is made.
//
// Preview deploys share the production database, so they never migrate unless
// PREVIEW_DATABASE_IS_ISOLATED=true is set for a separate preview database.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { planBaseline, shouldMigrate } from "./migrate-plan.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const schema = `${root}prisma/schema.prisma`;

function prisma(args, { allowed = [0], quiet = false } = {}) {
  const result = spawnSync("npx", ["prisma", ...args], {
    cwd: root,
    encoding: "utf8",
    env: process.env,
  });
  if (result.error) throw result.error;
  if (!quiet || !allowed.includes(result.status)) {
    process.stdout.write(result.stdout);
    process.stderr.write(result.stderr);
  }
  if (!allowed.includes(result.status)) {
    throw new Error(`prisma ${args[0]} ${args[1] ?? ""} failed with exit code ${result.status}`);
  }
  return result;
}

async function readDatabase(url) {
  const client = new PrismaClient({ datasourceUrl: url });
  try {
    const tables = await client.$queryRaw`
      SELECT table_name::text AS name FROM information_schema.tables
      WHERE table_schema = current_schema() AND table_type = 'BASE TABLE'`;
    const names = tables.map((table) => table.name);
    const applied = names.includes("_prisma_migrations")
      ? await client.$queryRaw`
          SELECT migration_name AS name FROM "_prisma_migrations"
          WHERE finished_at IS NOT NULL AND rolled_back_at IS NULL`
      : [];
    return {
      hasTables: names.some((name) => name !== "_prisma_migrations"),
      applied: applied.map((migration) => migration.name),
    };
  } finally {
    await client.$disconnect();
  }
}

async function main() {
  if (!shouldMigrate(process.env)) {
    console.log("Not a production deploy: leaving the database schema unchanged.");
    return;
  }

  const url = process.env.DATABASE_URL_UNPOOLED;
  if (!url || !process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL and DATABASE_URL_UNPOOLED must both be set to deploy.");
  }

  const snapshots = readdirSync(`${root}prisma/baseline`)
    .filter((file) => file.endsWith(".prisma"))
    .map((file) => file.replace(/\.prisma$/, ""))
    .sort();

  const diff = (name, extra = []) =>
    prisma(
      ["migrate", "diff", "--from-url", url, "--to-schema-datamodel", `${root}prisma/baseline/${name}.prisma`, ...extra],
      { allowed: [0, 2], quiet: true },
    );

  const plan = planBaseline({
    ...(await readDatabase(url)),
    snapshots,
    matches: (name) => diff(name, ["--exit-code"]).status === 0,
  });

  if (plan.error) {
    console.error(`Difference from the first snapshot:\n${diff(snapshots[0]).stdout}`);
    throw new Error(plan.error);
  }

  for (const name of plan.resolve) {
    if (!existsSync(`${root}prisma/migrations/${name}/migration.sql`)) {
      throw new Error(`Snapshot ${name} has no matching migration.`);
    }
    console.log(`Already in the database, recording as applied: ${name}`);
    prisma(["migrate", "resolve", "--applied", name, "--schema", schema]);
  }

  prisma(["migrate", "deploy", "--schema", schema]);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
