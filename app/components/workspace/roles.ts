import type { WorkspaceRole } from "../../../shared/utils/planning.ts";

export function canManageMember(actor: WorkspaceRole, target: WorkspaceRole, next?: WorkspaceRole) {
  return actor === "owner" || (actor === "admin" && target !== "owner" && next !== "owner");
}

export function canInvite(role: WorkspaceRole) {
  return role !== "owner";
}
