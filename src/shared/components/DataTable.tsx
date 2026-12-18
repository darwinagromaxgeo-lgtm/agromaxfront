import React from 'react';

interface Column<T> {
  key: string;
  header: string;
  render?: (item: T) => React.ReactNode;
  /** Let long text wrap instead of forcing a single line (default: no wrap). */
  wrap?: boolean;
  /** Extra classes for the cells of this column. */
  className?: string;
  headerClassName?: string;
}
interface DataTableProps<T> {
  columns: Column<T>[];
  data: T[];
  isLoading?: boolean;
  onRowClick?: (item: T) => void;
  hoverClass?: string;
  rowClassName?: (item: T) => string;
  /** When given, phones and tablets show these cards and the table appears from `lg`. */
  mobileCard?: (item: T) => React.ReactNode;
  /** Replaces the default "No hay datos disponibles" row. */
  emptyState?: React.ReactNode;
}

function useOverflowHint(resetKey: string) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [hint, setHint] = React.useState(false);
  const update = React.useCallback(() => {
    const element = ref.current;
    if (!element) return;
    setHint(element.scrollLeft + element.clientWidth < element.scrollWidth - 1);
  }, []);
  React.useEffect(() => {
    const element = ref.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    if (element.firstElementChild) observer.observe(element.firstElementChild);
    return () => observer.disconnect();
  }, [update, resetKey]);
  return { ref, hint, update };
}

export function DataTable<T extends { id?: string }>({
  columns,
  data,
  isLoading,
  onRowClick,
  hoverClass,
  rowClassName,
  mobileCard,
  emptyState,
}: DataTableProps<T>) {
  const overflow = useOverflowHint(`${isLoading ? 1 : 0}:${data.length}`);

  if (isLoading)
    return (
      <div aria-busy="true" aria-label="Cargando" className="bg-white rounded-xl shadow-card p-4 animate-pulse space-y-3">
        {[...Array(5)].map((_, i) => (
          <div key={i} className="h-12 bg-gray-100 rounded-lg" />
        ))}
      </div>
    );

  const empty = emptyState ?? <span className="text-sm text-gray-400">No hay datos disponibles</span>;

  const table = (
    <div className="relative">
      <div ref={overflow.ref} onScroll={overflow.update} className="overflow-x-auto bg-white rounded-xl shadow-card">
        <table className="min-w-full">
          <thead>
            <tr className="border-b border-gray-100">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 sm:px-6 py-3 text-left text-[11px] font-semibold text-gray-500 uppercase tracking-wider bg-gray-50/60 ${col.headerClassName || ''}`.trim()}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {data.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="px-6 py-10 text-center">
                  {empty}
                </td>
              </tr>
            ) : (
              data.map((item, index) => (
                <tr
                  key={item.id || index}
                  onClick={() => onRowClick?.(item)}
                  className={`transition-colors ${onRowClick ? 'cursor-pointer' : ''} ${
                    rowClassName ? rowClassName(item) : hoverClass || (onRowClick ? 'hover:bg-primary-50/40' : '')
                  }`.trim()}
                >
                  {columns.map((col) => (
                    <td
                      key={col.key}
                      className={`px-4 sm:px-6 py-3.5 ${col.wrap ? 'whitespace-normal break-words' : 'whitespace-nowrap'} text-sm text-gray-700 ${col.className || ''}`.trim()}
                    >
                      {col.render ? col.render(item) : (item as any)[col.key]}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {overflow.hint && (
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-10 rounded-r-xl bg-gradient-to-l from-white via-white/70 to-transparent" />
      )}
    </div>
  );

  if (!mobileCard) return table;

  return (
    <>
      <div className="space-y-2 lg:hidden">
        {data.length === 0
          ? <div className="rounded-xl border border-dashed border-gray-200 bg-white px-4 py-10 text-center">{empty}</div>
          : data.map((item, index) => <React.Fragment key={item.id || index}>{mobileCard(item)}</React.Fragment>)}
      </div>
      <div className="hidden lg:block">{table}</div>
    </>
  );
}
