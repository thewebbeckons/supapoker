interface Row { id: string; sortOrder: number }

// Move to the target's slot, even when intervening rows are hidden by filters.
export function moveOrder(rows: Row[], source: string, target: string) {
  const from = rows.findIndex(row => row.id === source);
  const to = rows.findIndex(row => row.id === target);
  if (from < 0 || to < 0 || from === to) return null;
  const before = rows[from < to ? to : to - 1];
  const after = rows[from < to ? to + 1 : to];
  if (!before) return after!.sortOrder - 1024;
  if (!after) return before.sortOrder + 1024;
  return (before.sortOrder + after.sortOrder) / 2;
}
