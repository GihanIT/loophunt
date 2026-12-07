/**
 * Pure LOD selection helper used by the client renderer and asset pipeline.
 *
 * `thresholds` are ascending distance boundaries between LOD levels. A mesh at
 * distance d uses level 0 while d < thresholds[0], level 1 while d <
 * thresholds[1], and so on. The returned index is always in
 * [0, thresholds.length].
 */
export function selectLodIndex(distance: number, thresholds: readonly number[]): number {
  if (Number.isNaN(distance) || distance < 0) return 0;
  if (distance === Number.POSITIVE_INFINITY) return thresholds.length;
  let index = 0;
  while (index < thresholds.length && distance >= thresholds[index]) index++;
  return index;
}

/** Validate an ascending LOD threshold list. */
export function validateLodThresholds(thresholds: readonly number[]): string[] {
  const issues: string[] = [];
  let previous = -Infinity;
  thresholds.forEach((value, index) => {
    if (!Number.isFinite(value) || value < 0) {
      issues.push(`thresholds[${index}] must be a non-negative finite number`);
    } else if (value <= previous) {
      issues.push(`thresholds[${index}] must be greater than the previous threshold`);
    }
    previous = value;
  });
  return issues;
}
