import { and, eq } from "drizzle-orm";
import { db, schema } from "#server/db";
import { z } from "zod";
import type { Sprint } from "#shared/types/planning";
import { validateSprintDates } from "./-helpers";

const nullableDate = z.string().trim().transform(v => (v === "" ? null : v)).nullable();

const updateSprintSchema = z.object({
  name: z.string().trim().min(1, "Sprint name is required.").max(120),
  goal: z.string().trim().max(2000).transform(v => (v === "" ? null : v)).nullable(),
  startsOn: nullableDate,
  endsOn: nullableDate,
}).partial().strict().refine(value => Object.keys(value).length > 0, "Nothing to update.");

export default defineEventHandler(async (event): Promise<Sprint> => {
  const { workspace } = await requireWorkspace(event);
  const sprintId = getRouterParam(event, "sprintId") ?? "";
  const body = await readValidatedBody(event, updateSprintSchema.parse);

  const sprint = await db.query.sprints.findFirst({
    where: and(eq(schema.sprints.workspaceId, workspace.id), eq(schema.sprints.id, sprintId)),
  });
  if (!sprint) {
    throw createError({ statusCode: 404, message: "Sprint not found." });
  }
  if (sprint.status === "completed") {
    throw createError({ statusCode: 409, message: "Completed sprints can't be edited." });
  }

  const nextStartsOn = body.startsOn === undefined ? sprint.startsOn : body.startsOn;
  const nextEndsOn = body.endsOn === undefined ? sprint.endsOn : body.endsOn;
  const dateError = validateSprintDates(nextStartsOn, nextEndsOn);
  if (dateError) {
    throw createError({ statusCode: 400, message: dateError });
  }

  const [updated] = await db
    .update(schema.sprints)
    .set({
      ...(body.name !== undefined ? { name: body.name } : {}),
      ...(body.goal !== undefined ? { goal: body.goal } : {}),
      ...(body.startsOn !== undefined ? { startsOn: body.startsOn } : {}),
      ...(body.endsOn !== undefined ? { endsOn: body.endsOn } : {}),
      updatedAt: new Date(),
    })
    .where(and(eq(schema.sprints.id, sprint.id), eq(schema.sprints.workspaceId, workspace.id)))
    .returning();

  if (!updated) {
    throw createError({ statusCode: 404, message: "Sprint not found." });
  }

  return mapSprint(updated);
});
