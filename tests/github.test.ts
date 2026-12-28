import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { verifyGithub, overallReview, githubTransition } from "../server/utils/github-rules.ts";

test("signature covers exact UTF-8 bytes and requires a configured secret", async () => {
  const body = new TextEncoder().encode('{"name":"é"}\n');
  const signature = "sha256=" + createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(await verifyGithub("secret", body, signature), true);
  assert.equal(await verifyGithub("secret", body.slice(0, -1), signature), false);
  assert.equal(await verifyGithub("secret", body, signature + "0"), false);
  assert.equal(await verifyGithub(null, body, signature), false);
  assert.equal(await verifyGithub("secret", body), false);
});

test("a dismissal is pending and no longer blocks another reviewer", () => {
  assert.equal(overallReview(["approved", "changes_requested"]), "changes_requested");
  assert.equal(overallReview(["approved", "pending"]), "approved");
  assert.equal(overallReview(["commented", "pending"]), "commented");
  assert.equal(overallReview([]), "pending");
});

test("only PR transitions move eligible items", () => {
  assert.equal(githubTransition("todo", "draft", "open", ["open"]), "in_review");
  assert.equal(githubTransition("in_progress", "open", "open", ["open"]), undefined);
  for (const status of ["triage", "declined", "backlog", "done"] as const)
    assert.equal(githubTransition(status, undefined, "open", ["open"]), undefined);
  assert.equal(githubTransition("in_review", "open", "merged", ["draft", "merged"]), undefined);
  assert.equal(githubTransition("in_review", "open", "closed", ["closed", "merged"]), "done");
  assert.equal(githubTransition("in_review", "open", "closed", ["closed"]), "in_progress");
});
