export function calculateTargetProgress(current: number, target: number | null, baseline: number): number | null {
  if (target === null) return null;
  if (current >= target) return 100;
  const distance = target - baseline;
  if (distance <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((current - baseline) / distance) * 100)));
}