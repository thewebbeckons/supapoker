import { z } from "zod";
import { WORK_ITEM_PRIORITIES, WORK_ITEM_STATUSES, WORK_ITEM_TYPES } from "#shared/utils/planning";

const updateItemSchema = z.object({
  title: z.string().trim().min(1).max(240),
  description: z.string().trim().max(20_000).nullable(),
  type: z.enum(WORK_ITEM_TYPES),
  priority: z.enum(WORK_ITEM_PRIORITIES),
  status: z.enum(WORK_ITEM_STATUSES),
  sprintId: z.string().nullable(),
  projectId: z.string().nullable(),
  assigneeUserId: z.string().nullable(),
  estimate: z.number().min(0).max(1000).nullable(),
  declineReason: z.string().trim().max(1000).nullable(),
  sortOrder: z.number().finite(),
}).partial().strict().refine(value => Object.keys(value).length > 0, "Nothing to update.");

export default defineEventHandler(async (event) => {
  const { user, workspace } = await requireWorkspace(event);
  const patch = await readValidatedBody(event, updateItemSchema.parse);
  const item = await requireWorkItem(workspace.id, getRouterParam(event, "itemId") ?? "");
  return mapWorkItem(workspace, await updateWorkItem(workspace, item, patch, user.id));
});
