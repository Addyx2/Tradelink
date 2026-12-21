/** Only production deploys migrate, unless previews have their own database. */
export function shouldMigrate(env) {
  if (env.VERCEL_ENV === "production") return true;
  return env.VERCEL_ENV === "preview" && env.PREVIEW_DATABASE_IS_ISOLATED === "true";
}

/**
 * Decides which migrations a `db push` database already contains.
 * Snapshots are sorted oldest first and named after their migration.
 *
 * @param {{ hasTables: boolean, applied: string[], snapshots: string[], matches: (name: string) => boolean }} input
 * @returns {{ resolve: string[], error?: string }}
 */
export function planBaseline({ hasTables, applied, snapshots, matches }) {
  const pending = snapshots.filter((name) => !applied.includes(name));
  if (!hasTables || pending.length === 0) return { resolve: [] };

  const match = [...pending].reverse().find(matches);
  if (match) return { resolve: pending.filter((name) => name <= match) };

  // With no history at all, migrating an unrecognised schema is unsafe.
  if (applied.length === 0) {
    return {
      resolve: [],
      error: "The database schema matches no known snapshot, so nothing was changed. Compare it with prisma/baseline before deploying.",
    };
  }
  return { resolve: [] };
}
