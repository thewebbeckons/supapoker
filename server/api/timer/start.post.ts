import { z } from "zod";
import { isWithinOneDayOfServer } from "~/components/time/-helpers";

const startTimerSchema = z.object({
  workspaceSlug: z.string().trim().min(1, "Workspace is required."),
  projectId: z.string().trim().min(1, "Project is required."),
  workItemId: z.string().trim().min(1).nullable().optional(),
  note: optionalNoteSchema,
  entryDate: dateStringSchema,
}).strict();

/**
 * Starts a timer for the caller. If another timer is already running (even in
 * another workspace), stops it and starts the new one in a single D1 batch.
 */
export default defineEventHandler(async (event) => {
  const user = await requireRegisteredAppUser(event);
  const body = await readValidatedBody(event, startTimerSchema.parse);

  if (!isWithinOneDayOfServer(body.entryDate)) {
    throw createError({
      statusCode: 400,
      message: "Entry date must be within one day of today.",
    });
  }

  const { workspace } = await requireWorkspaceAccessBySlug(user.id, body.workspaceSlug, "member");
  const project = await requireProject(workspace.id, body.projectId);
  const workItem = await validateWorkItemForProject(workspace.id, project.id, body.workItemId);

  const { started, stopped } = await startTimerAtomically({
    userId: user.id,
    workspace,
    projectId: project.id,
    workItemId: workItem?.id ?? null,
    note: body.note ?? null,
    entryDate: body.entryDate,
  });

  const [timer, stoppedEntry] = await Promise.all([
    mapEntryWithWorkspace(started),
    stopped ? mapEntryWithWorkspace(stopped) : null,
  ]);

  setResponseStatus(event, 201);
  return { timer, stopped: stoppedEntry };
});
