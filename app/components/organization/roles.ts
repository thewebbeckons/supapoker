import type { OrganizationRole } from "../../../shared/utils/planning.ts";

export function canManageMember(actor: OrganizationRole, target: OrganizationRole, next?: OrganizationRole) {
  return actor === "owner" || (actor === "admin" && target !== "owner" && next !== "owner");
}
