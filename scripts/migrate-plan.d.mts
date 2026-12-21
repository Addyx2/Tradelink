export function shouldMigrate(env: Record<string, string | undefined>): boolean;
export function planBaseline(input: {
  hasTables: boolean;
  applied: string[];
  snapshots: string[];
  matches: (name: string) => boolean;
}): { resolve: string[]; error?: string };
