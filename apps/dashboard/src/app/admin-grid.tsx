import * as React from 'react';
import {
  DataGrid,
  DataGridColumnHeader,
  DataGridTable,
  dataGridFeatures,
  useTable,
  type ColumnDef,
  type DataGridFeatures,
  type SortingState,
} from '@smartapp/ui/components/reui/data-grid/index';
import { cn } from 'cn';
import { GRID_I18N, GridPager } from './grid-pager.js';

// Shops A and Payments A (T132): 50 rows a page, sorted by any column with a header button.
const ADMIN_PAGE_SIZE = 50;

export type AdminColumn<T extends object> = ColumnDef<DataGridFeatures, T, unknown>;

/** A column header that sorts (ReUI Data Grid column header). */
export function sortHeader<T extends object>(
  title: string,
  end = false,
): NonNullable<AdminColumn<T>['header']> {
  function SortableHeader({
    column,
  }: {
    column: Parameters<typeof DataGridColumnHeader<T, unknown>>[0]['column'];
  }) {
    // A number column lines its header up with its right-aligned cells.
    const header = <DataGridColumnHeader column={column} title={title} />;
    return end ? <div className="flex w-full justify-end">{header}</div> : header;
  }
  return SortableHeader;
}

/**
 * Super Admin's list on a tablet or laptop: the ReUI Data Grid with sorting and the pager. A row opens the
 * shop panel. Phones use Item rows instead.
 */
export function AdminGrid<T extends object & { id: string }>({
  rows,
  columns,
  sort,
  onOpen,
  openId,
  fill = false,
}: {
  rows: T[];
  columns: AdminColumn<T>[];
  sort?: SortingState;
  onOpen?: (row: T) => void;
  // The row open beside the list (T253): it stays marked.
  openId?: string | undefined;
  // The table takes the room that is left and scrolls inside it, under its own header.
  fill?: boolean | undefined;
}) {
  const [sorting, setSorting] = React.useState<SortingState>(sort ?? []);
  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: rows,
    getRowId: (row) => row.id,
    state: { sorting, rowSelection: openId ? { [openId]: true } : {} },
    enableRowSelection: openId !== undefined,
    onSortingChange: setSorting,
    initialState: { pagination: { pageIndex: 0, pageSize: ADMIN_PAGE_SIZE } },
  });
  return (
    <DataGrid
      table={table}
      recordCount={rows.length}
      i18n={GRID_I18N}
      tableLayout={{ dense: false }}
      tableClassNames={{
        headerSticky: 'sticky top-0 z-20 bg-muted font-medium text-foreground',
        bodyRow: onOpen
          ? 'h-16 cursor-pointer transition-colors duration-base hover:bg-muted/40 active:bg-muted/60 data-[state=selected]:bg-primary-soft'
          : 'h-14',
      }}
      {...(onOpen ? { onRowClick: (row: T) => onOpen(row) } : {})}
    >
      <div
        className={cn(
          'overflow-hidden rounded-2xl border border-border bg-card shadow-xs',
          fill && 'flex min-h-0 flex-col',
        )}
      >
        <div
          className={cn(
            'w-full overflow-x-auto',
            fill && 'scrollbar-fine min-h-0 flex-1 overflow-y-auto',
          )}
        >
          <DataGridTable />
        </div>
        <div className="shrink-0">
          <GridPager count={rows.length} />
        </div>
      </div>
    </DataGrid>
  );
}
