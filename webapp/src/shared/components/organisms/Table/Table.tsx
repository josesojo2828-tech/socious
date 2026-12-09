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
  'h-9 px-3.5 text-left font-mono text-[12px] font-medium uppercase tracking-[0.07em] text-base-content/55';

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
  zebra = false,
  stickyHeader = false,
}: TableProps<T>) => {
  const { t } = useTranslation();

  const cellPadding = compact ? 'px-3.5 py-1.5' : 'px-3.5 py-2.5';

  return (
    <div className={cn('table-scroll-container w-full overflow-x-auto bg-base-100', className)}>
      <table className="w-full min-w-[720px] text-left">
        <thead
          className={cn(
            'border-b border-base-300 bg-base-100',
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

        <tbody>
          {data.map((entity) => (
            <tr
              key={`row-${(entity as unknown as TableRow).id}`}
              className="border-b border-base-300/70 transition-colors last:border-b-0 hover:bg-secondary/[0.02]"
            >
              {columns.map((col) => (
                <td
                  key={`${(entity as unknown as TableRow).id}-${col.field}-${col.formatter || 'default'}`}
                  className={cn(
                    cellPadding,
                    'align-middle text-[13px] leading-snug text-base-content',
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
