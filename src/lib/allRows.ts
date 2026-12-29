const PAGE = 1000;

/**
 * Reads every matching row. The API returns at most 1,000 rows per request without saying so,
 * so any total over a growing table must come through here. The query needs a unique order, such as `id`.
 */
export const allRows = async <T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> => {
  const rows: T[] = [];
  for (;;) {
    const { data, error } = await page(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < PAGE) return rows;
  }
};
