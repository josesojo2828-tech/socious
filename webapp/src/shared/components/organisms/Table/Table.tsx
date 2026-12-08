import { cn } from '@/shared/lib/utils';
import { TableProps } from './Table.types';
import { useTranslation } from '@/context/i18n.context';
import { ExtractValue } from '../DynamicTable/StractValue';
import { TableActions } from './TableActions';
import type { TableRow } from '@/types/backend/table.type';

/**
 * Formatters whose output is a right-aligned, tabular number. Alignment is
 * derived from the column definition so no screen has to restate it.
 */
const NUMERIC_FORMATTERS = new Set(['currency', 'number', 'percentage']);

const isNumeric = (formatter?: string) =>
  formatter ? NUMERIC_FORMATTERS.has(formatter) : false;

const HEADER_CELL =
  'whitespace-nowrap px-3 py-2 text-[11px] font-semibold uppercase tracking-wider text-base-content/55';

export const Table = <T,>({
  data,
  columns,
  actions,
  className,
  onAction,
  renderCell,
  extraActions,
  openModal,
  compact = false,
  zebra = true,
  stickyHeader = false,
}: TableProps<T>) => {
  const { t } = useTranslation();

  const cellPadding = compact ? 'px-3 py-1.5' : 'px-3 py-2.5';

  return (
    <div className={cn('table-scroll-container w-full overflow-x-auto bg-base-100', className)}>
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead
          className={cn(
            'border-b border-base-300 bg-base-200/60',
            stickyHeader && 'sticky top-0 z-10',
          )}
        >
          <tr>
            {columns.map((col, index) => (
              <th
                key={index}
                scope="col"
                style={col.width ? { width: col.width } : undefined}
                className={cn(
                  HEADER_CELL,
                  col.className,
                  isNumeric(col.formatter) && 'text-right',
                )}
              >
                {t(col.label)}
              </th>
            ))}
            <th scope="col" className={cn(HEADER_CELL, 'w-px text-right')}>
              Acciones
            </th>
          </tr>
        </thead>

        <tbody className="divide-y divide-base-300/70">
          {data.map((entity, rowIndex) => (
            <tr
              key={`row-${(entity as unknown as TableRow).id}`}
              className={cn(
                'transition-colors hover:bg-primary/[0.04]',
                zebra && rowIndex % 2 === 1 && 'bg-base-200/25',
              )}
            >
              {columns.map((col) => (
                <td
                  key={`${(entity as unknown as TableRow).id}-${col.field}-${col.formatter || 'default'}`}
                  className={cn(
                    cellPadding,
                    'align-middle text-base-content',
                    col.className,
                    isNumeric(col.formatter) && 'text-right tabular-nums',
                  )}
                >
                  {renderCell?.(col.field, entity) ?? (
                    <ExtractValue formatter={col.formatter} value={col.field} object={entity} />
                  )}
                </td>
              ))}

              <td className={cn(cellPadding, 'align-middle')}>
                <div className="flex items-center justify-end gap-0.5">
                  <TableActions
                    t={t}
                    actions={actions}
                    onDelete={() => onAction && onAction('delete', entity)}
                    onUpdate={() => onAction && onAction('update', entity)}
                    onView={() => onAction && onAction('view', entity)}
                  />
                  {extraActions && openModal && extraActions(entity, openModal)}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};
