import { db, schema } from "#server/db";
import { z } from "zod";
import type { Sprint } from "#shared/types/planning";
import { validateSprintDates } from "./-helpers";

const optionalDate = z.string().trim().transform(v => (v === "" ? null : v)).nullable().optional();

const createSprintSchema = z.object({
  name: z.string().trim().min(1, "Sprint name is required.").max(120),
  goal: z.string().trim().max(2000).transform(v => (v === "" ? null : v)).nullable().optional(),
  startsOn: optionalDate,
  endsOn: optionalDate,
}).strict();

export default defineEventHandler(async (event): Promise<Sprint> => {
  const { workspace } = await requireWorkspace(event);
  const body = await readValidatedBody(event, createSprintSchema.parse);

  const startsOn = body.startsOn ?? null;
  const endsOn = body.endsOn ?? null;
  const dateError = validateSprintDates(startsOn, endsOn);
  if (dateError) {
    throw createError({ statusCode: 400, message: dateError });
  }

  const now = new Date();
  const [created] = await db
    .insert(schema.sprints)
    .values({
      id: crypto.randomUUID(),
      workspaceId: workspace.id,
      name: body.name,
      goal: body.goal ?? null,
      status: "planned",
      startsOn,
      endsOn,
      createdAt: now,
      updatedAt: now,
    })
    .returning();

  setResponseStatus(event, 201);
  return mapSprint(created!);
});
