import type { GridApi } from "ag-grid-community";

/** The pinned "Total" row at the bottom of a grid. */
export type TotalRow = { id: "__total" };

export const isTotal = (row: unknown): row is TotalRow =>
  (row as TotalRow | null)?.id === "__total";

/** Downloads the grid's rows as CSV, using each column's plain value. */
export function exportCsv(api: GridApi, columns: { value?: unknown }[], fileName: string) {
  api.exportDataAsCsv({
    fileName,
    columnKeys: columns.flatMap((c, i) => (c.value ? [`c${i}`] : [])),
    skipPinnedBottom: true,
  });
}
