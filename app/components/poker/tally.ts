export interface VoteTally {
  value: string;
  count: number;
}

/** Counts votes per card, most popular first, then in deck order. */
export function tallyVotes(votes: Record<string, string>, deck: readonly string[]): VoteTally[] {
  const counts = new Map<string, number>();
  for (const value of Object.values(votes)) counts.set(value, (counts.get(value) ?? 0) + 1);

  return [...counts]
    .map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || deck.indexOf(a.value) - deck.indexOf(b.value));
}
