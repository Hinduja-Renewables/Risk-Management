import { ArrowDownWideNarrow, ArrowUpWideNarrow, ChevronDown, ChevronsUpDown, Download, Filter, Search, X } from 'lucide-react';
import { Fragment, useMemo, useState, useRef, useEffect } from 'react';
import { loadXlsx } from '../../utils/lazyXlsx';
import EmptyState from './EmptyState';
import Pagination from './Pagination';
import clsx from 'clsx';

// Case-insensitive substring match.
const matches = (text, query) => {
  if (!query) return true;
  if (text === null || text === undefined) return false;
  return String(text).toLowerCase().includes(String(query).toLowerCase());
};

const sortData = (rows, key, direction) => {
  if (!key) return rows;
  return [...rows].sort((a, b) => {
    const left = a[key];
    const right = b[key];
    if (left === right) return 0;
    if (left === null || left === undefined) return 1;
    if (right === null || right === undefined) return -1;
    if (typeof left === 'number' && typeof right === 'number') {
      return direction === 'asc' ? left - right : right - left;
    }
    const comparison = String(left).localeCompare(String(right));
    return direction === 'asc' ? comparison : -comparison;
  });
};

const SortIcon = ({ active, direction }) => {
  if (!active) return <ChevronsUpDown size={12} className="text-slate-400 dark:text-slate-500" />;
  return direction === 'asc' ? (
    <ArrowUpWideNarrow size={12} className="text-brand-700 dark:text-brand-300" />
  ) : (
    <ArrowDownWideNarrow size={12} className="text-brand-700 dark:text-brand-300" />
  );
};

const FilterPopup = ({ column, value, onChange, onClose }) => {
  const popupRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (popupRef.current && !popupRef.current.contains(event.target)) {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [onClose]);

  return (
    <div
      ref={popupRef}
      className="absolute top-full left-0 z-50 mt-1 min-w-[200px] rounded-md border border-enterprise-line bg-white dark:bg-slate-800 p-3 shadow-xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="text-[11px] font-bold text-enterprise-muted">Filter {column.label}</span>
        <button onClick={onClose} className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200">
          <X size={14} />
        </button>
      </div>

      {column.filterType === 'select' ? (
        <select
          className="w-full rounded border border-enterprise-line bg-white dark:bg-slate-900 px-2 py-1.5 text-[12px] text-enterprise-text outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
          value={value || 'All'}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="All">All Options</option>
          {(column.filterOptions || []).map((opt) => (
            <option key={typeof opt === 'string' ? opt : opt.value} value={typeof opt === 'string' ? opt : opt.value}>
              {typeof opt === 'string' ? opt : opt.label}
            </option>
          ))}
        </select>
      ) : column.filterType === 'date-range' ? (
        <div className="flex flex-col gap-2">
          <div className="space-y-1">
            <span className="text-[10px] text-enterprise-muted">From</span>
            <input
              type="date"
              className="w-full rounded border border-enterprise-line bg-white dark:bg-slate-900 px-2 py-1 text-[12px] text-enterprise-text outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
              value={value?.from || ''}
              onChange={(e) => onChange({ ...(value || {}), from: e.target.value })}
            />
          </div>
          <div className="space-y-1">
            <span className="text-[10px] text-enterprise-muted">To</span>
            <input
              type="date"
              className="w-full rounded border border-enterprise-line bg-white dark:bg-slate-900 px-2 py-1 text-[12px] text-enterprise-text outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
              value={value?.to || ''}
              onChange={(e) => onChange({ ...(value || {}), to: e.target.value })}
            />
          </div>
        </div>
      ) : (
        <input
          type="text"
          placeholder={`Search ${column.label}...`}
          className="w-full rounded border border-enterprise-line bg-white dark:bg-slate-900 px-2 py-1.5 text-[12px] text-enterprise-text outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500"
          value={value || ''}
          onChange={(e) => onChange(e.target.value)}
          autoFocus
        />
      )}

      {(value && value !== 'All' && (typeof value !== 'object' || value.from || value.to)) && (
        <button
          onClick={() => onChange(column.filterType === 'date-range' ? {} : '')}
          className="mt-2 w-full text-center text-[11px] font-medium text-brand-600 dark:text-brand-300 hover:text-brand-700"
        >
          Clear Filter
        </button>
      )}
    </div>
  );
};

const DataTable = ({
  columns,
  rows = [],
  rowKey,
  selectable = false,
  selectedRows = [],
  onSelectedRowsChange,
  emptyTitle = 'No records found',
  emptyDescription = 'Try adjusting your search or filters.',
  rowClassName,
  onRowClick,
  defaultSort,
  pageSize = 25,
  // false: render every row and let the table body scroll on its own (no pager).
  paginated = true,
  exportable = true,
  exportFileName = 'export',
  onVisibleRowsChange,
  // Extra controls rendered in the toolbar: `toolbar` sits beside the search
  // box, `actions` beside the Export button.
  toolbar = null,
  actions = null,
  // (filteredRows) => ({ [columnKey]: node }) rendered as a total row.
  footer = null,
  // Optional per-row detail. (row) => node, rendered in a full-width row beneath
  // its parent when expanded; returning null means that row doesn't expand.
  renderExpanded = null,
  // Table-level minimum width, for wide grids that must scroll sideways.
  minWidth,
  // Server-driven mode (opt-in). When set, `rows` is one already-filtered,
  // already-sorted page and the component stops doing any of that itself: it
  // just reports search/sort/filter/page changes through onQueryChange /
  // onPageChange and renders what it's given.
  serverMode = false,
  totalRows,
  page: controlledPage,
  onPageChange,
  onQueryChange,
  onExport,
  loading = false,
}) => {
  const [sortConfig, setSortConfig] = useState(defaultSort || { key: '', direction: 'asc' });
  const [filters, setFilters] = useState({});
  const [globalSearch, setGlobalSearch] = useState('');
  const [activePopup, setActivePopup] = useState(null);
  const [page, setPage] = useState(1);
  const [expandedKeys, setExpandedKeys] = useState(() => new Set());
  const hasEmittedQuery = useRef(false);

  const toggleExpanded = (key) => setExpandedKeys((prev) => {
    const next = new Set(prev);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  });

  const filteredRows = useMemo(() => {
    if (serverMode) return rows;
    let result = rows;

    // Global Search
    if (globalSearch) {
      result = result.filter((row) => columns.some((col) => (
        col.filter ? col.filter(row[col.key], globalSearch, row) : matches(row[col.key], globalSearch)
      )));
    }

    // Column Filters
    const activeFilters = Object.entries(filters).filter(([_, val]) => {
      if (!val) return false;
      if (typeof val === 'object' && !Array.isArray(val)) return val.from || val.to;
      return val !== 'All';
    });

    if (activeFilters.length > 0) {
      result = result.filter((row) => {
        return activeFilters.every(([key, val]) => {
          const col = columns.find(c => c.key === key);
          const rowVal = row[key];
          if (!col) return true;

          if (col.filter) return col.filter(rowVal, val, row);
          if (col.filterType === 'select') return String(rowVal) === String(val);
          if (col.filterType === 'date-range') {
            if (!rowVal) return false;
            const d = new Date(rowVal);
            if (val.from && d < new Date(val.from)) return false;
            if (val.to && d > new Date(`${val.to}T23:59:59`)) return false;
            return true;
          }
          return matches(rowVal, val);
        });
      });
    }

    return sortData(result, sortConfig.key, sortConfig.direction);
  }, [serverMode, rows, sortConfig.key, sortConfig.direction, filters, columns, globalSearch]);

  const isAllSelected = selectable && filteredRows.length > 0 && selectedRows.length === filteredRows.length;
  const totalColumnCount = columns.length + (selectable ? 1 : 0) + (renderExpanded ? 1 : 0);

  // A paginated table shouldn't also scroll: page size is the number of rows
  // that actually fit the scroll box, so the only way down is the next-page
  // button. Server mode keeps the given pageSize - the parent fetches by it.
  // ponytail: average rendered row height; a row that wraps taller than the
  // rest can leave one row's worth of slack.
  const bodyRef = useRef(null);
  const lastBoxHeight = useRef(0);
  const [fitPageSize, setFitPageSize] = useState(null);
  const measureRef = useRef(() => {});
  useEffect(() => {
    const el = bodyRef.current;
    // No ResizeObserver (jsdom, older browsers): keep the given page size.
    if (serverMode || !paginated || !el || typeof ResizeObserver === 'undefined') return;
    const measure = () => {
      // Data rows only: the tall empty-state row (shown while loading) or an
      // expanded detail row would otherwise pass for the row height.
      const dataRows = [...el.querySelectorAll('tbody > tr[data-row]')];
      const rowHeight = dataRows.length
        ? dataRows.reduce((sum, tr) => sum + tr.offsetHeight, 0) / dataRows.length
        : 0;
      if (!rowHeight) return;
      const chrome = (el.querySelector('thead')?.offsetHeight || 0) + (el.querySelector('tfoot')?.offsetHeight || 0);
      const fits = Math.max(1, Math.floor((el.clientHeight - chrome) / rowHeight));
      // Only shrink, unless the box itself got taller: where the container is
      // sized by its own rows, letting it grow back would flap forever.
      const grew = el.clientHeight > lastBoxHeight.current;
      lastBoxHeight.current = el.clientHeight;
      setFitPageSize((prev) => (grew || prev === null ? fits : Math.min(prev, fits)));
    };
    measureRef.current = measure;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [serverMode, paginated]);
  // Rows arriving after load don't resize the box, so the observer won't fire.
  const hasRows = filteredRows.length > 0;
  useEffect(() => { if (hasRows) measureRef.current(); }, [hasRows]);
  const effectivePageSize = serverMode ? pageSize : (fitPageSize ?? pageSize);
  const paging = serverMode || paginated;

  const recordCount = serverMode ? (totalRows ?? rows.length) : filteredRows.length;
  const totalPages = Math.max(1, Math.ceil(recordCount / effectivePageSize));
  const safePage = serverMode ? (controlledPage ?? 1) : Math.min(page, totalPages);
  const pagedRows = useMemo(
    () => (serverMode ? rows : !paginated ? filteredRows : filteredRows.slice((safePage - 1) * effectivePageSize, safePage * effectivePageSize)),
    [serverMode, paginated, rows, filteredRows, safePage, effectivePageSize]
  );

  useEffect(() => {
    if (serverMode) return; // the parent owns paging here
    setPage(1);
  }, [serverMode, globalSearch, filters, sortConfig.key, sortConfig.direction, rows]);

  // Push search/sort/filter changes to the parent, debounced so typing in the
  // search box doesn't fire a request per keystroke. The first run is immediate
  // so the initial load isn't delayed.
  useEffect(() => {
    if (!serverMode || !onQueryChange) return undefined;
    if (!hasEmittedQuery.current) {
      hasEmittedQuery.current = true;
      onQueryChange({ search: globalSearch, sort: sortConfig, filters });
      return undefined;
    }
    const timer = setTimeout(() => {
      onQueryChange({ search: globalSearch, sort: sortConfig, filters });
    }, 300);
    return () => clearTimeout(timer);
  }, [serverMode, onQueryChange, globalSearch, sortConfig, filters]);

  // Only re-emit when the visible rows actually change. `filteredRows` re-memoizes
  // whenever `columns` changes identity, and callers build their column array
  // inline - so without this guard a parent that stores the rows in state would
  // loop: emit -> setState -> render -> new columns -> emit.
  const lastEmittedRows = useRef(null);
  useEffect(() => {
    if (!onVisibleRowsChange) return;
    const prev = lastEmittedRows.current;
    if (prev && prev.length === filteredRows.length && prev.every((row, i) => row === filteredRows[i])) return;
    lastEmittedRows.current = filteredRows;
    onVisibleRowsChange(filteredRows);
  }, [filteredRows, onVisibleRowsChange]);

  // Exports exactly what's on screen: the filtered + sorted rows, raw values
  // (column.exportValue overrides column.render, which produces JSX).
  const handleExport = async () => {
    const XLSX = await loadXlsx();
    const exportRows = filteredRows.map((row) => {
      const record = {};
      columns.forEach((col) => {
        if (col.exportable === false) return;
        record[col.label] = col.exportValue ? col.exportValue(row[col.key], row) : row[col.key];
      });
      return record;
    });
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Data');
    XLSX.writeFile(wb, `${exportFileName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const handleSort = (key, sortable = true) => {
    if (!sortable) return;
    setSortConfig((prev) => {
      if (prev.key !== key) return { key, direction: 'asc' };
      return { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' };
    });
  };

  const toggleRow = (key) => {
    if (!onSelectedRowsChange) return;
    if (selectedRows.includes(key)) {
      onSelectedRowsChange(selectedRows.filter((item) => item !== key));
    } else {
      onSelectedRowsChange([...selectedRows, key]);
    }
  };

  const toggleAll = () => {
    if (!onSelectedRowsChange) return;
    if (isAllSelected) {
      onSelectedRowsChange([]);
    } else {
      onSelectedRowsChange(filteredRows.map((item) => item[rowKey]));
    }
  };

  // Frozen columns: `sticky: 'left' | 'right'` on a column def. Offsets come from
  // the declared widths of the sticky columns before it, so a wide register can
  // keep its key columns in view while the rest scrolls sideways.
  const stickyStyle = (column, index) => {
    if (!column.sticky) return undefined;
    const px = (w) => parseInt(String(w || 0), 10) || 0;
    if (column.sticky === 'right') {
      const after = columns.slice(index + 1).filter(c => c.sticky === 'right');
      return { position: 'sticky', right: after.reduce((sum, c) => sum + px(c.width), 0), zIndex: 20, background: 'var(--bg-card)' };
    }
    const before = columns.slice(0, index).filter(c => c.sticky === 'left');
    const lead = (renderExpanded ? 32 : 0) + (selectable ? 40 : 0);
    return { position: 'sticky', left: lead + before.reduce((sum, c) => sum + px(c.width), 0), zIndex: 20, background: 'var(--bg-card)' };
  };

  // Headers follow their column's alignment so a centred / right-aligned number
  // column doesn't sit under a left-aligned label.
  const headerAlign = (className = '') =>
    className.includes('text-center') ? 'justify-center' : className.includes('text-right') ? 'justify-end' : '';

  const isFilterActive = (key) => {
    const val = filters[key];
    if (!val) return false;
    if (typeof val === 'object') return !!(val.from || val.to);
    return val !== 'All';
  };

  return (
    // grow + min-h-0 (not flex-1) so the table fills a height-constrained flex
    // parent, but still falls back to content height where the parent has no
    // definite height - flex-basis:0 would collapse it to nothing there.
    <div className="flex flex-col gap-2 grow min-h-0">
      {/* Table Header Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1 shrink-0">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" size={14} />
          <input
            type="text"
            placeholder="Search all columns..."
            className="w-full rounded-md border border-enterprise-line bg-white dark:bg-slate-950 py-1.5 pl-8 pr-3 text-[12px] text-enterprise-text placeholder:text-enterprise-muted outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 transition-all"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
          />
        </div>
        {toolbar ? <div className="flex flex-wrap items-center gap-2 grow sm:px-3">{toolbar}</div> : null}
        <div className="flex items-center gap-3 ml-auto">
          <div className="text-[11px] text-enterprise-muted whitespace-nowrap">
            {serverMode
              ? `Showing ${rows.length} of ${recordCount} records`
              : `Showing ${filteredRows.length} of ${rows.length} records`}
          </div>
          {exportable && (
            <button
              type="button"
              onClick={onExport || handleExport}
              className="btn-secondary !h-7 !px-3 text-[11px] flex items-center gap-1.5 shrink-0"
            >
              <Download size={13} /> Export
            </button>
          )}
          {actions}
        </div>
      </div>

      {/* No vh-based max-height: viewport units inside the app's zoomed root
          render at 0.8x, so a calc(100vh - ...) cap left every table ~20%
          short of the space it had, with dead white space underneath. */}
      <div ref={bodyRef} className={clsx('table-container custom-scrollbar grow min-h-0', loading && 'opacity-60')}>
        <table className="enterprise-table mobile-cards min-w-full" style={minWidth ? { minWidth } : undefined}>
          <thead>
            <tr>
              {renderExpanded ? <th className="w-8" /> : null}
              {selectable ? (
                <th className="w-10">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 rounded border-enterprise-line bg-white dark:bg-slate-700 dark:border-slate-600"
                  />
                </th>
              ) : null}
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="group"
                  style={{
                    ...(column.width ? { width: column.width, minWidth: column.width } : {}),
                    ...(stickyStyle(column, columns.indexOf(column)) || {}),
                    ...(column.sticky ? { zIndex: 30 } : {}),
                    // Every th is sticky (z-index 10), so each one is its own
                    // stacking context and a neighbour would paint over an open
                    // filter popup. Lift the one that owns the popup above them.
                    ...(activePopup === column.key ? { zIndex: 60 } : {}),
                  }}
                >
                  <div className={clsx("relative flex items-center gap-1.5", headerAlign(column.className))}>
                    <button
                      type="button"
                      onClick={() => handleSort(column.key, column.sortable !== false)}
                      className={clsx(
                        "flex items-center gap-1 transition hover:text-enterprise-text",
                        sortConfig.key === column.key && "text-brand-700 dark:text-brand-300"
                      )}
                      disabled={column.sortable === false}
                    >
                      <span>{column.label}</span>
                      {column.sortable !== false && (
                        <SortIcon active={sortConfig.key === column.key} direction={sortConfig.direction} />
                      )}
                    </button>

                    {column.filterable !== false && (
                      <div className="relative inline-flex items-center">
                        <button
                          type="button"
                          onClick={() => setActivePopup(activePopup === column.key ? null : column.key)}
                          className={clsx(
                            "rounded p-0.5 transition-colors hover:bg-enterprise-panel-hover",
                            isFilterActive(column.key) ? "text-brand-600 dark:text-brand-300" : "text-enterprise-muted group-hover:text-enterprise-text"
                          )}
                        >
                          <Filter size={11} fill={isFilterActive(column.key) ? "currentColor" : "none"} />
                        </button>

                        {activePopup === column.key && (
                          <FilterPopup
                            column={column}
                            value={filters[column.key]}
                            onChange={(val) => setFilters(prev => ({ ...prev, [column.key]: val }))}
                            onClose={() => setActivePopup(null)}
                          />
                        )}
                      </div>
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {!filteredRows.length ? (
              <tr>
                <td colSpan={totalColumnCount} className="py-12">
                  <EmptyState title={emptyTitle} description={emptyDescription} />
                </td>
              </tr>
            ) : (
              pagedRows.map((row) => {
                const key = row[rowKey];
                const detail = renderExpanded ? renderExpanded(row) : null;
                const isExpanded = detail && expandedKeys.has(key);
                return (
                  <Fragment key={key}>
                    <tr
                      data-row
                      onClick={onRowClick ? (e) => {
                        if (e.target.closest('button') || e.target.closest('a') || e.target.closest('input') || e.target.closest('select')) return;
                        onRowClick(row);
                      } : undefined}
                      className={clsx(
                        onRowClick && 'cursor-pointer',
                        rowClassName && rowClassName(row)
                      )}
                    >
                      {renderExpanded ? (
                        <td className="w-8">
                          {detail ? (
                            <button
                              type="button"
                              aria-expanded={!!isExpanded}
                              aria-label={isExpanded ? 'Collapse row' : 'Expand row'}
                              // Stops the row's own click handler firing too, so
                              // expanding never also opens the row's modal.
                              onClick={(e) => { e.stopPropagation(); toggleExpanded(key); }}
                              className="rounded p-1 text-enterprise-muted transition-colors hover:bg-enterprise-panel-hover hover:text-enterprise-text"
                            >
                              <ChevronDown size={13} className={clsx('transition-transform', !isExpanded && '-rotate-90')} />
                            </button>
                          ) : null}
                        </td>
                      ) : null}
                      {selectable ? (
                        <td className="w-10">
                          <input
                            type="checkbox"
                            checked={selectedRows.includes(key)}
                            onChange={() => toggleRow(key)}
                            onClick={(e) => e.stopPropagation()}
                            className="h-3.5 w-3.5 rounded border-enterprise-line bg-white dark:bg-slate-700 dark:border-slate-600"
                          />
                        </td>
                      ) : null}
                      {columns.map((column, colIndex) => (
                        // data-label is what the phone layout prints as each
                        // value's label once the table stacks into cards.
                        <td
                          key={`${key}-${column.key}`}
                          className={clsx('align-top', column.className)}
                          style={stickyStyle(column, colIndex)}
                          data-label={typeof column.label === 'string' ? column.label : undefined}
                        >
                          {column.render ? column.render(row[column.key], row) : row[column.key]}
                        </td>
                      ))}
                    </tr>
                    {isExpanded ? (
                      <tr className="bg-enterprise-bg">
                        <td colSpan={totalColumnCount} className="p-0">{detail}</td>
                      </tr>
                    ) : null}
                  </Fragment>
                );
              })
            )}
          </tbody>
          {footer && filteredRows.length ? (
            <tfoot>
              <tr className="bg-enterprise-panel-hover font-semibold border-t border-enterprise-line">
                {renderExpanded ? <td className="w-8" /> : null}
                {selectable ? <td className="w-10" /> : null}
                {(() => {
                  const cells = footer(filteredRows) || {};
                  return columns.map((column) => (
                    <td key={`total-${column.key}`}>{cells[column.key] ?? ''}</td>
                  ));
                })()}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {paging && <Pagination
        page={safePage}
        totalPages={totalPages}
        onPageChange={serverMode ? (onPageChange ?? setPage) : setPage}
        total={recordCount}
        pageSize={effectivePageSize}
      />}
    </div>
  );
};

export default DataTable;
