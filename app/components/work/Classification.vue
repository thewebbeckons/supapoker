<script setup lang="ts">
import { choices, priorities, types, type classification } from "./fields";

const fields = defineModel<ReturnType<typeof classification>>({ required: true });
const { data: projects, error: projectError } = useProjectOptions();
const { data: members, error: memberError } = useWorkspaceMembers();
</script>

<template>
  <WorkSelect v-model="fields.projectId" label="Project or asset" :options="choices(projects, 'No project')" />
  <WorkSelect v-model="fields.type" label="Type" :options="types" />
  <WorkSelect v-model="fields.priority" label="Priority" :options="priorities" />
  <WorkSelect v-model="fields.assigneeUserId" label="Assignee" :options="choices(members.filter(m => m.role !== 'requester'), 'Unassigned')" />
  <p v-if="projectError || memberError" role="alert" class="col-span-full text-error">Could not load all projects and members.</p>
</template>
