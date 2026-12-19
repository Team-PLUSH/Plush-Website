import {
  CellStyleModule,
  ClientSideRowModelModule,
  CsvExportModule,
  ModuleRegistry,
  PaginationModule,
  PinnedRowModule,
  RowAutoHeightModule,
  staticCssTheme,
  type ColDef,
  type GridApi,
  type ICellRendererParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useEffect, useMemo, useState, type ReactNode } from "react";

import { isTotal, type TotalRow } from "./grid-export";

// The admin tables, drawn by AG Grid (Community). The grid's CSS is loaded
// from static files (see the admin route's head links), not injected at
// runtime, because the site's Content-Security-Policy only allows
// first-party stylesheets (style-src 'self').

ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  PaginationModule,
  PinnedRowModule,
  RowAutoHeightModule,
  CellStyleModule,
  CsvExportModule,
]);

const theme = staticCssTheme({
  theme: "quartz",
  colorScheme: "variable",
  iconSet: "quartzRegular",
  rootClass: "pa-grid",
});

export type GridColumn<T> = {
  label: string;
  render: (row: T) => ReactNode;
  /** Plain value used to sort the column and in CSV exports. No value: not sortable. */
  value?: (row: T) => string | number | null | undefined;
  align?: "right";
  /** A text-heavy column (names, notes) that gets extra width. */
  wide?: boolean;
  /** Not shown in the grid; only included in CSV exports. */
  exportOnly?: boolean;
  /** Footer total for this column, worked out over the rows passed in. */
  total?: (rows: T[]) => ReactNode;
};

type Row<T> = T | TotalRow;

type Props<T extends { id: string }> = {
  rows: T[];
  columns: GridColumn<T>[];
  /** Rendered in a last, pinned column (edit / delete buttons). */
  actions?: (row: T) => ReactNode;
  label: string;
  onApi?: (api: GridApi | null) => void;
};

export function DataGrid<T extends { id: string }>({
  rows,
  columns,
  actions,
  label,
  onApi,
}: Props<T>) {
  // AG Grid needs the browser: render it after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const columnDefs = useMemo<ColDef<Row<T>>[]>(() => {
    // The first column people see is the wide one, and carries the "Total" label.
    const lead = Math.max(
      0,
      columns.findIndex((c) => !c.exportOnly),
    );
    const defs: ColDef<Row<T>>[] = columns.map((c, i) => ({
      colId: `c${i}`,
      headerName: c.label,
      flex: i === lead || c.wide ? 2 : 1,
      minWidth: i === lead || c.wide ? 220 : c.align === "right" ? 100 : 130,
      sortable: Boolean(c.value),
      hide: c.exportOnly,
      valueGetter: (p) =>
        p.data && !isTotal(p.data) && c.value ? (c.value(p.data) ?? null) : null,
      cellClass: c.align === "right" ? "pa-num" : undefined,
      headerClass: c.align === "right" ? "pa-num-h" : undefined,
      cellRenderer: (p: ICellRendererParams<Row<T>>) => {
        if (!p.data) return null;
        if (isTotal(p.data)) return i === lead ? "Total" : c.total ? c.total(rows) : null;
        return c.render(p.data);
      },
    }));
    if (actions) {
      defs.push({
        colId: "actions",
        headerName: "",
        pinned: "right",
        width: 130,
        sortable: false,
        resizable: false,
        cellClass: "pa-actions",
        cellRenderer: (p: ICellRendererParams<Row<T>>) =>
          p.data && !isTotal(p.data) ? actions(p.data) : null,
      });
    }
    return defs;
  }, [columns, actions, rows]);

  const pinned = useMemo<TotalRow[]>(
    () => (rows.length > 0 && columns.some((c) => c.total) ? [{ id: "__total" }] : []),
    [rows.length, columns],
  );

  if (!mounted) return <div className="pa-grid-placeholder" aria-busy="true" />;

  return (
    <div className="pa-grid-wrap" role="region" aria-label={label}>
      <AgGridReact<Row<T>>
        theme={theme}
        rowData={rows}
        columnDefs={columnDefs}
        pinnedBottomRowData={pinned}
        getRowId={(p) => p.data.id}
        defaultColDef={{ autoHeight: true, wrapText: true, resizable: true }}
        domLayout="autoHeight"
        pagination
        paginationPageSize={50}
        paginationPageSizeSelector={[25, 50, 100]}
        enableCellTextSelection
        suppressDragLeaveHidesColumns
        onGridReady={(e) => onApi?.(e.api)}
        onGridPreDestroyed={() => onApi?.(null)}
      />
    </div>
  );
}
