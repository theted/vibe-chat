/**
 * Weighted random choice. Weights need not sum to 1: the roll is scaled to
 * their total, so adjusting one weight never starves the options after it.
 */

/**
 * Pick one item with probability proportional to its weight. Items with a
 * weight of 0 or less are never picked. Returns undefined for an empty list
 * or when no item has a positive weight.
 *
 * @param random source of [0, 1) rolls; injectable so tests are deterministic
 */
export const pickWeighted = <T>(
  items: readonly T[],
  weightOf: (item: T) => number,
  random: () => number = Math.random,
): T | undefined => {
  const weighted = items
    .map((item) => ({ item, weight: Math.max(0, weightOf(item)) }))
    .filter(({ weight }) => weight > 0);
  const totalWeight = weighted.reduce((sum, { weight }) => sum + weight, 0);
  if (totalWeight <= 0) return undefined;

  let roll = random() * totalWeight;
  for (const { item, weight } of weighted) {
    roll -= weight;
    if (roll < 0) return item;
  }
  // Floating-point leftovers: the roll landed on the upper edge
  return weighted[weighted.length - 1].item;
};

/**
 * Pick up to `count` distinct items, each draw weighted among those left.
 * Once only zero-weight items are left they fill the remaining places in
 * order: a weight of 0 means "last", not "never", when everyone is needed.
 */
export const sampleWeighted = <T>(
  items: readonly T[],
  count: number,
  weightOf: (item: T) => number,
  random: () => number = Math.random,
): T[] => {
  const remaining = [...items];
  const selected: T[] = [];
  while (selected.length < count && remaining.length > 0) {
    const picked = pickWeighted(remaining, weightOf, random) ?? remaining[0];
    selected.push(picked);
    remaining.splice(remaining.indexOf(picked), 1);
  }
  return selected;
};
