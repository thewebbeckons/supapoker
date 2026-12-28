import type { ProjectRef, Workspace, WorkspaceMember } from "#shared/types/planning";
import { hasWorkspaceRole, type WorkspaceRole } from "#shared/utils/planning";

/** Everything the caller belongs to. Shared across the app. */
export function useWorkspaces() {
  return useAsyncData<Workspace[]>("workspaces", () => $fetch<Workspace[]>("/api/workspaces"), {
    default: () => [],
  });
}

/** The workspace named in the current `/w/[workspace]` route. */
export function useWorkspace() {
  const route = useRoute();
  const slug = computed(() => String(route.params.workspace ?? ""));
  const { data: workspaces, status, refresh } = useWorkspaces();
  const workspace = computed(() => workspaces.value.find(item => item.slug === slug.value) ?? null);

  /** `can("member")` is false for requesters. Servers enforce this again. */
  function can(minimum: WorkspaceRole) {
    return Boolean(workspace.value && hasWorkspaceRole(workspace.value.role, minimum));
  }

  /** App path inside this workspace: `path("board")` -> `/w/acme/board`. */
  function path(suffix = "") {
    return `/w/${slug.value}${suffix ? `/${suffix}` : ""}`;
  }

  /** API path inside this workspace: `api("items")`. */
  function api(suffix: string) {
    return `/api/workspaces/${slug.value}/${suffix}`;
  }

  return { slug, workspace, workspaces, status, refresh, can, path, api };
}

export function useWorkspaceMembers() {
  const { slug, api } = useWorkspace();
  return useAsyncData<WorkspaceMember[]>(
    () => `workspace-members-${slug.value}`,
    () => $fetch<WorkspaceMember[]>(api("members")),
    { default: () => [] },
  );
}

/** Unarchived projects and assets, for pickers. */
export function useProjectOptions() {
  const { slug, api } = useWorkspace();
  return useAsyncData<ProjectRef[]>(
    () => `workspace-project-options-${slug.value}`,
    () => $fetch<ProjectRef[]>(api("project-options")),
    { default: () => [] },
  );
}

export interface PipelineCounts {
  triage: number;
  backlog: number;
  planning: number;
  board: number;
  review: number;
}

/** Sidebar counts. Call the returned `refresh` after anything changes stage. */
export function usePipeline() {
  const { slug, api, can } = useWorkspace();
  return useAsyncData<PipelineCounts | null>(
    () => `workspace-pipeline-${slug.value}`,
    async () => (can("member") ? $fetch<PipelineCounts>(api("pipeline")) : null),
    { default: () => null, watch: [() => can("member")] },
  );
}
