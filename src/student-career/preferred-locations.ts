export function normalizePreferredLocations(values: string[]): string[] {
  const seen = new Set<string>();
  return values.map((value) => value.trim()).filter((value) => {
    const key = value.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  }).slice(0, 20);
}

export function addPreferredLocation(values: string[], value: string): string[] {
  return normalizePreferredLocations([...values, value]);
}

export function updatePreferredLocation(values: string[], previous: string, next: string): string[] {
  return normalizePreferredLocations(values.map((value) => value === previous ? next : value));
}

export function removePreferredLocation(values: string[], value: string): string[] {
  return values.filter((item) => item !== value);
}