export function hasValidLocationSelection(input: string, selected: unknown | null, edited: boolean): boolean {
  return !edited || !input.trim() || selected !== null;
}

export function hasUnselectedLocationSearch(input: string): boolean {
  return input.trim().length > 0;
}