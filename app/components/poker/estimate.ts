export function nearestEstimate(average: number | null, cards: readonly string[]) {
  if (average === null) return null;
  let best: number | null = null;
  for (const card of cards) {
    const value = Number(card);
    if (!card.trim() || !Number.isFinite(value) || value < 0) continue;
    if (best === null || Math.abs(value - average) < Math.abs(best - average)) best = value;
  }
  return best;
}
