import type { ChecksState, PullRequestState, ReviewState, WorkItemStatus } from "../../shared/utils/planning.ts";

export async function verifyGithub(secret: string | null, body: Uint8Array<ArrayBuffer>, header = "") {
  const valid = /^sha256=[a-f0-9]{64}$/.test(header);
  const signature = new Uint8Array(32);
  if (valid) for (let i = 0; i < 32; i++) signature[i] = parseInt(header.slice(7 + i * 2, 9 + i * 2), 16);
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret || "missing"),
    { name: "HMAC", hash: "SHA-256" }, false, ["verify"]);
  // WebCrypto performs the MAC comparison in native code.
  return await crypto.subtle.verify("HMAC", key, signature, body) && valid && Boolean(secret);
}

export function overallReview(states: ReviewState[]): ReviewState {
  if (states.includes("changes_requested")) return "changes_requested";
  if (states.includes("approved")) return "approved";
  return states.includes("commented") ? "commented" : "pending";
}

export function githubTransition(status: WorkItemStatus, previous: PullRequestState | undefined,
  current: PullRequestState, linked: PullRequestState[]) {
  if (previous === current) return;
  if (current === "open" && (status === "todo" || status === "in_progress")) return "in_review";
  if (status !== "in_review" || !linked.length || linked.some(s => s === "open" || s === "draft")) return;
  return linked.includes("merged") ? "done" : "in_progress";
}

export const checkPriority = ["failure", "pending", "success", "none"] as const satisfies readonly ChecksState[];

export function overallChecks(states: ChecksState[]): ChecksState {
  return checkPriority.find(state => states.includes(state)) ?? "none";
}

export function suiteState(status: string, conclusion: string | null, runs?: number): ChecksState {
  // GitHub creates placeholder suites for installed apps that may never start.
  if (status === "queued" && !runs && !conclusion) return "none";
  if (!conclusion) return "pending";
  return ["success", "neutral", "skipped"].includes(conclusion) ? "success" : "failure";
}
