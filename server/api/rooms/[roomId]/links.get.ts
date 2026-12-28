import { and, eq, ne, or } from "drizzle-orm";
import { db, schema } from "hub:db";

export default defineEventHandler(async event => {
  const user = await requireAppUser(event);
  const roomId = getRouterParam(event, "roomId")!;
  await requireRoomParticipant(roomId, user.id);
  if (isAnonymousAppUser(user)) return {};
  const { workItems, workspaces, workspaceMembers } = schema;
  const rows = await db.select({ slug: workspaces.slug, number: workItems.number, story: workItems.pokerStoryId })
    .from(workItems).innerJoin(workspaces, eq(workspaces.id, workItems.workspaceId))
    .innerJoin(workspaceMembers, and(eq(workspaceMembers.workspaceId, workspaces.id), eq(workspaceMembers.userId, user.id)))
    .where(and(eq(workItems.pokerRoomId, roomId),
      or(ne(workspaceMembers.role, "requester"), eq(workItems.requesterUserId, user.id))));
  return Object.fromEntries(rows.map(row => [row.story, `/w/${row.slug}?item=${row.number}`]));
});
