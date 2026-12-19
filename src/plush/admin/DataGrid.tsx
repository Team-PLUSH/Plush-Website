import {
  CellStyleModule,
  ClientSideRowModelModule,
  CsvExportModule,
  ModuleRegistry,
  PaginationModule,
  PinnedRowModule,
  RenderApiModule,
  RowApiModule,
  RowAutoHeightModule,
  RowStyleModule,
  staticCssTheme,
  type ColDef,
  type GridApi,
  type ICellRendererParams,
  type RowClassParams,
} from "ag-grid-community";
import { AgGridReact } from "ag-grid-react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { isTotal, type TotalRow } from "./grid-export";

// The admin tables, drawn by AG Grid (Community). The grid's CSS is loaded
// from static files (see the admin route's head links), not injected at
// runtime, because the site's Content-Security-Policy only allows
// first-party stylesheets (style-src 'self').

ModuleRegistry.registerModules([
  ClientSideRowModelModule,
  PaginationModule,
  PinnedRowModule,
  RenderApiModule,
  RowApiModule,
  RowAutoHeightModule,
  RowStyleModule,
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
  /** A row on its way out (being deleted): it fades before it's removed. */
  leavingId?: string | null;
};

/** How long a just-added row stays highlighted. */
const FRESH_MS = 1800;

export function DataGrid<T extends { id: string }>({
  rows,
  columns,
  actions,
  label,
  onApi,
  leavingId = null,
}: Props<T>) {
  // AG Grid needs the browser: render it after hydration.
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Rows that just appeared (added by you or a teammate) flash lavender, and a
  // row being deleted fades out. Kept in refs so getRowClass stays the same
  // function; the grid is asked to redraw the rows whose class changed.
  const api = useRef<GridApi | null>(null);
  const known = useRef<Set<string> | null>(null);
  const fresh = useRef(new Set<string>());
  const leaving = useRef<string | null>(null);
  const timers = useRef(new Set<number>());
  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach((t) => window.clearTimeout(t));
  }, []);

  useEffect(() => {
    // Every row id this grid has shown, so rows coming back after a search or
    // filter is cleared don't count as new.
    const ids = rows.map((r) => r.id);
    const before = known.current;
    known.current = new Set([...(before ?? []), ...ids]);
    if (!before) return; // first load: nothing is "new"
    const added = ids.filter((id) => !before.has(id));
    if (added.length === 0 || added.length > 20) return; // an import: don't flash everything
    added.forEach((id) => fresh.current.add(id));
    const timer = window.setTimeout(() => {
      timers.current.delete(timer);
      added.forEach((id) => fresh.current.delete(id));
      redraw(api.current, added);
    }, FRESH_MS);
    timers.current.add(timer);
  }, [rows]);

  useEffect(() => {
    const previous = leaving.current;
    leaving.current = leavingId;
    redraw(
      api.current,
      [previous, leavingId].filter((id): id is string => Boolean(id)),
    );
  }, [leavingId]);

  const getRowClass = useMemo(
    () => (p: RowClassParams<Row<T>>) => {
      const id = p.data && !isTotal(p.data) ? p.data.id : null;
      if (!id) return undefined;
      if (id === leaving.current) return "pa-row-leaving";
      if (fresh.current.has(id)) return "pa-row-new";
      return undefined;
    },
    [],
  );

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

  if (!mounted) {
    return (
      <div className="pa-grid-placeholder" aria-busy="true" aria-label={`Loading ${label}`}>
        <span />
        <span />
        <span />
        <span />
      </div>
    );
  }

  return (
    <div className="pa-grid-wrap" role="region" aria-label={label}>
      <AgGridReact<Row<T>>
        theme={theme}
        rowData={rows}
        columnDefs={columnDefs}
        pinnedBottomRowData={pinned}
        getRowId={(p) => p.data.id}
        getRowClass={getRowClass}
        defaultColDef={{ autoHeight: true, wrapText: true, resizable: true }}
        domLayout="autoHeight"
        pagination
        paginationPageSize={50}
        paginationPageSizeSelector={[25, 50, 100]}
        enableCellTextSelection
        suppressDragLeaveHidesColumns
        onGridReady={(e) => {
          api.current = e.api;
          onApi?.(e.api);
        }}
        onGridPreDestroyed={() => {
          api.current = null;
          onApi?.(null);
        }}
      />
    </div>
  );
}

/** Re-renders just these rows, so a changed row class takes effect. */
function redraw(api: GridApi | null, ids: string[]) {
  if (!api || ids.length === 0 || api.isDestroyed()) return;
  const rowNodes = ids.flatMap((id) => {
    const node = api.getRowNode(id);
    return node ? [node] : [];
  });
  if (rowNodes.length > 0) api.redrawRows({ rowNodes });
}
