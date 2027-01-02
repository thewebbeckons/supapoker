export default defineEventHandler(async event => listWorkspacesFor(await requireAppUser(event)));
