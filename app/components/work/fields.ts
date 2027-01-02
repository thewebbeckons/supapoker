import type { WorkItem } from "#shared/types/planning";
import { WORK_ITEM_TYPES, WORK_ITEM_TYPE_DISPLAY, WORK_ITEM_PRIORITIES, WORK_ITEM_PRIORITY_DISPLAY } from "#shared/utils/planning";

export const types = WORK_ITEM_TYPES.map(value => ({ value, label: WORK_ITEM_TYPE_DISPLAY[value].label }));
export const priorities = WORK_ITEM_PRIORITIES.map(value => ({ value, label: WORK_ITEM_PRIORITY_DISPLAY[value].label }));

export function choices(rows: { id: string; name: string }[], empty: string) {
  return [{ value: null, label: empty }, ...rows.map(row => ({ value: row.id, label: row.name }))];
}

export function classification(item: WorkItem) {
  return {
    type: item.type, priority: item.priority,
    projectId: item.project?.id ?? null, assigneeUserId: item.assignee?.id ?? null,
  };
}
