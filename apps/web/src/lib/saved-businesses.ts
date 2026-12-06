/** null disables the filter; an empty Set intentionally shows no saved results. */
export function savedBusinesses<T extends { id: string }>(rows: T[], ids: ReadonlySet<string> | null): T[] {
  return ids === null ? rows : rows.filter((row) => ids.has(row.id));
}

export function retainedSelection<T extends { id: string }>(previous: Pick<T, 'id'> | null, rows: T[]): T | null {
  return rows.find((row) => row.id === previous?.id) ?? null;
}
