import assert from "node:assert/strict";
import test from "node:test";
import { canInvite, canManageMember } from "../app/components/workspace/roles.ts";
import { WORKSPACE_ROLES } from "../shared/utils/planning.ts";

test("only owners can manage or grant ownership", () => {
  for (const role of WORKSPACE_ROLES) {
    assert.equal(canManageMember(role, "owner"), role === "owner");
    assert.equal(canManageMember(role, "member", "owner"), role === "owner");
    assert.equal(canManageMember(role, "owner", "member"), role === "owner");
  }
});

test("admins manage peers and lower roles, regular members cannot", () => {
  for (const role of WORKSPACE_ROLES.filter(canInvite)) {
    assert.ok(canManageMember("admin", role));
    assert.ok(canManageMember("admin", "requester", role));
    assert.equal(canManageMember("member", role), false);
    assert.equal(canManageMember("requester", role, "admin"), false);
  }
  assert.deepEqual(WORKSPACE_ROLES.filter(canInvite), ["admin", "member", "requester"]);
});
