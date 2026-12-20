import { z } from "zod";

const createStoriesSchema = z.object({
  titles: z.array(z.string().trim().min(1).max(240)).min(1).max(50),
});

export default defineEventHandler(async (event) => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId");
  if (!roomId) throw createError({ statusCode: 400, message: "Room ID is required." });

  await requireRoomAdmin(roomId, user.id);
  const body = await readValidatedBody(event, createStoriesSchema.parse);

  const result = await getRoomSessionStub(event, roomId)
    .createStories(roomId, body.titles)
    .catch((error: unknown) => {
      throw toRoomSessionHttpError(error);
    });

  scheduleRoomSummaryUpdate(event, roomId, { activeStoryTitle: result.activeStoryTitle });
  setResponseStatus(event, 201);
  return result.stories;
});
