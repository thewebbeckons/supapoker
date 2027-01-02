import { z } from "zod";
import { WORK_ITEM_PRIORITIES, WORK_ITEM_TYPES } from "#shared/utils/planning";

const request = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().min(1).max(20000),
  projectId: z.string().min(1).nullish(),
  type: z.enum(WORK_ITEM_TYPES).optional(),
  priority: z.enum(WORK_ITEM_PRIORITIES).optional(),
}).strict();

export default defineEventHandler(async event => {
  const { workspace, user } = await requireWorkspace(event, "requester");
  const input = await readValidatedBody(event, request.parse);
  const item = await createWorkItem(workspace, user.id, input);
  setResponseStatus(event, 201);
  return mapWorkItem(workspace, item);
});
