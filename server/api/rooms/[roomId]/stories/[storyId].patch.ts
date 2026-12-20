import { z } from "zod";

const updateStorySchema = z.object({
  title: z.string().trim().min(1).max(240),
});

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  const storyId = getRouterParam(event, "storyId");
  if (!roomId || !storyId) throw createError({ statusCode: 400, message: "Room ID and story ID are required." });

  await requireRoomAdmin(roomId, user.id);
  const body = await readValidatedBody(event, updateStorySchema.parse);

  const result = await getRoomSessionStub(event, roomId)
    .updateStory(storyId, body.title)
    .catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });

  scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
  return result.story;
});
