import * as React from 'react';
import { LockIcon } from 'lucide-react';
import { formatManila, formatStorage, settingsWords, type StoredFile } from '@smartapp/core';
import { Checkbox } from '@smartapp/ui/components/checkbox';
import {
  DataGrid,
  DataGridTable,
  dataGridFeatures,
  useTable,
  type ColumnDef,
  type DataGridFeatures,
} from '@smartapp/ui/components/reui/data-grid/index';
import { cn } from 'cn';
import { GRID_ALL_ROWS } from '@/app/grid-pager';
import { FilePicture } from './file-picture.js';
import { fileTitle } from '@/app/stored-file-title';
import { fileLine } from './file-text.js';

const W = settingsWords.storage.library;

/** The same photos as rows, for an owner who looks for a date or a size (ReUI Data Grid). */
export function PhotoList({
  files,
  picked,
  onToggle,
  onOpen,
}: {
  files: StoredFile[];
  picked: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onOpen: (id: string) => void;
}) {
  const columns = React.useMemo<ColumnDef<DataGridFeatures, StoredFile, unknown>[]>(
    () => [
      {
        id: 'pick',
        header: () => <span className="sr-only">{W.pick}</span>,
        cell: ({ row }) => (
          <label className="-m-2 flex size-11 items-center justify-center">
            <Checkbox
              checked={picked.has(row.original.id)}
              onCheckedChange={() => onToggle(row.original.id)}
              aria-label={W.pickOne(fileTitle(row.original))}
            />
          </label>
        ),
        size: 48,
      },
      {
        id: 'photo',
        header: W.cols.photo,
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => onOpen(row.original.id)}
            className="flex min-h-11 w-full min-w-0 items-center gap-3 rounded-lg text-left outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
          >
            <span className="size-10 shrink-0 overflow-hidden rounded-lg bg-muted">
              <FilePicture file={row.original} width={80} />
            </span>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{fileTitle(row.original)}</span>
              <span className="truncate text-xs text-muted-foreground tabular-nums">
                {fileLine(row.original)}
              </span>
            </span>
          </button>
        ),
        size: 200,
      },
      {
        id: 'uploaded',
        header: W.cols.uploaded,
        cell: ({ row }) => (
          <span className="text-sm text-muted-foreground tabular-nums">
            {formatManila(row.original.uploadedAt, 'date')}
          </span>
        ),
        size: 104,
      },
      {
        id: 'size',
        header: () => <span className="block w-full text-right">{W.cols.size}</span>,
        cell: ({ row }) => (
          <span className="block text-right tabular-nums">{formatStorage(row.original.bytes)}</span>
        ),
        size: 80,
      },
      {
        id: 'status',
        header: W.cols.status,
        cell: ({ row }) => <FileStatus file={row.original} />,
        size: 130,
      },
    ],
    [picked, onToggle, onOpen],
  );

  const table = useTable({
    features: dataGridFeatures,
    columns,
    data: files,
    getRowId: (row) => row.id,
    initialState: { pagination: { pageIndex: 0, pageSize: GRID_ALL_ROWS } },
  });

  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
      <div className="w-full overflow-x-auto">
        <DataGrid
          table={table}
          recordCount={files.length}
          tableLayout={{ dense: false }}
          tableClassNames={{
            headerSticky: 'sticky top-0 z-20 bg-muted font-medium text-foreground',
            bodyRow: 'h-14',
          }}
        >
          <DataGridTable />
        </DataGrid>
      </div>
    </div>
  );
}

/** "Can delete" in green, or a lock and why it stays. */
export function FileStatus({ file, className }: { file: StoredFile; className?: string }) {
  if (!file.lock)
    return (
      <span className={cn('text-sm font-medium text-success-text', className)}>{W.canDelete}</span>
    );
  return (
    <span className={cn('flex min-w-0 items-center gap-1.5 text-sm font-medium', className)}>
      <LockIcon aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="truncate">{W.locks[file.lock]}</span>
    </span>
  );
}
