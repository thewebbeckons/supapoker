import type { schema } from "#server/db";
import type { Sprint } from "#shared/types/planning";

export function mapSprint(row: typeof schema.sprints.$inferSelect): Sprint {
  return {
    id: row.id,
    name: row.name,
    goal: row.goal,
    status: row.status,
    startsOn: row.startsOn,
    endsOn: row.endsOn,
    completedAt: row.completedAt?.toISOString() ?? null,
  };
}
