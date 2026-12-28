import { z } from "zod";

export default defineEventHandler(async event => {
  const { workspace } = await requireWorkspace(event, "member");
  const { itemId } = await readValidatedBody(event, z.object({ itemId: z.string() }).parse);
  return withPlanningLock(event, workspace.id, async () => {
    const item = await requireWorkItem(workspace.id, itemId);
    if (item.pokerRoomId && item.pokerStoryId && item.estimate === null) {
      await reconcileStory(event, workspace, item.pokerRoomId, item.pokerStoryId);
    }
    return { ok: true };
  });
});
