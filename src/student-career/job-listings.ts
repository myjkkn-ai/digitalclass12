export async function loadPagedRows<T>(
  readPage: (from: number, to: number) => Promise<T[]>,
  pageSize = 500,
): Promise<T[]> {
  if (!Number.isInteger(pageSize) || pageSize < 1) throw new Error("Page size must be a positive integer.");

  const rows: T[] = [];
  for (let from = 0; ; from += pageSize) {
    const page = await readPage(from, from + pageSize - 1);
    rows.push(...page);
    if (page.length < pageSize) return rows;
  }
}

export function uniqueById<T extends { id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    if (seen.has(row.id)) return false;
    seen.add(row.id);
    return true;
  });
}

export function uniqueBySourceExternalId<T extends { id: string; source: string; external_id: string }>(rows: T[]): T[] {
  const seen = new Set<string>();
  return rows.filter((row) => {
    const externalId = row.external_id.trim().toLocaleLowerCase();
    const key = externalId ? `${row.source.toLocaleLowerCase()}:${externalId}` : `id:${row.id}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function chunksOf<T>(values: T[], size: number): T[][] {
  if (!Number.isInteger(size) || size < 1) throw new Error("Chunk size must be a positive integer.");
  const chunks: T[][] = [];
  for (let index = 0; index < values.length; index += size) chunks.push(values.slice(index, index + size));
  return chunks;
}

export function rankListingsByScore<T extends { published_at: string | null }>(
  rows: T[],
  scoreFor: (row: T) => number,
): T[] {
  return rows
    .map((row, index) => ({ row, index, score: scoreFor(row) }))
    .sort((left, right) => {
      if (right.score !== left.score) return right.score - left.score;
      const leftDate = left.row.published_at ? Date.parse(left.row.published_at) || 0 : 0;
      const rightDate = right.row.published_at ? Date.parse(right.row.published_at) || 0 : 0;
      return rightDate - leftDate || left.index - right.index;
    })
    .map(({ row }) => row);
}