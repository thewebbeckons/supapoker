import assert from "node:assert/strict";
import test from "node:test";
import { canManageMember } from "../app/components/organization/roles.ts";
import { ORGANIZATION_ROLES } from "../shared/utils/planning.ts";

test("only owners can manage or grant ownership", () => {
  for (const role of ORGANIZATION_ROLES) {
    assert.equal(canManageMember(role, "owner"), role === "owner");
    assert.equal(canManageMember(role, "member", "owner"), role === "owner");
    assert.equal(canManageMember(role, "owner", "member"), role === "owner");
  }
});

test("admins manage peers and lower roles, regular members cannot", () => {
  for (const role of ORGANIZATION_ROLES.filter((r) => r !== "owner")) {
    assert.ok(canManageMember("admin", role));
    assert.ok(canManageMember("admin", "member", role));
    assert.equal(canManageMember("member", role), false);
    assert.equal(canManageMember("member", role, "admin"), false);
  }
});
