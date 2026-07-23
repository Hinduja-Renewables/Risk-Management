import { ArrowDownWideNarrow, ArrowUpWideNarrow, ChevronsUpDown, Filter, Search, X } from 'lucide-react';
import { useMemo, useState, useRef, useEffect } from 'react';
import EmptyState from './EmptyState';
import clsx from 'clsx';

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
}) => {
  const [sortConfig, setSortConfig] = useState(defaultSort || { key: '', direction: 'asc' });
  const [filters, setFilters] = useState({});
  const [globalSearch, setGlobalSearch] = useState('');
  const [activePopup, setActivePopup] = useState(null);

  const filteredRows = useMemo(() => {
    let result = rows;

    // Global Search
    if (globalSearch) {
      const query = globalSearch.toLowerCase();
      result = result.filter(row => {
        return columns.some(col => {
          const val = row[col.key];
          return String(val || '').toLowerCase().includes(query);
        });
      });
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

          if (col.filterType === 'select') return String(rowVal) === String(val);
          if (col.filterType === 'date-range') {
            if (!rowVal) return false;
            const d = new Date(rowVal);
            if (val.from && d < new Date(val.from)) return false;
            if (val.to && d > new Date(`${val.to}T23:59:59`)) return false;
            return true;
          }
          if (col.filter) return col.filter(rowVal, val, row);
          return String(rowVal || '').toLowerCase().includes(String(val).toLowerCase());
        });
      });
    }
    
    return sortData(result, sortConfig.key, sortConfig.direction);
  }, [rows, sortConfig.key, sortConfig.direction, filters, columns, globalSearch]);

  const isAllSelected = selectable && filteredRows.length > 0 && selectedRows.length === filteredRows.length;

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

  const isFilterActive = (key) => {
    const val = filters[key];
    if (!val) return false;
    if (typeof val === 'object') return !!(val.from || val.to);
    return val !== 'All';
  };

  return (
    <div className="flex flex-col gap-2 flex-1 min-h-0">
      {/* Table Header Controls */}
      <div className="flex items-center justify-between px-3 py-2 bg-slate-50/50 dark:bg-slate-800/20 border border-slate-100 dark:border-slate-850 rounded-xl mb-1 shrink-0 gap-4">
        <div className="relative w-64 flex items-center">
          <Search className="absolute left-2.5 text-slate-400 dark:text-slate-500" size={14} />
          <input
            type="text"
            placeholder="Search all columns..."
            className="w-full rounded-md border border-enterprise-line bg-white dark:bg-slate-900 py-1.5 pl-8 pr-3 text-[12px] text-enterprise-text outline-none focus:border-brand-500 focus:ring-1 focus:ring-brand-500 dark:focus:border-brand-400 dark:focus:ring-brand-400"
            value={globalSearch}
            onChange={(e) => setGlobalSearch(e.target.value)}
          />
        </div>
        <div className="text-[12px] text-enterprise-muted font-bold">
          Showing {filteredRows.length} of {rows.length} records
        </div>
      </div>

      <div className="flex-1 overflow-visible min-h-0 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="min-w-full border-separate border-spacing-0">
          <thead className="bg-slate-50 dark:bg-slate-800">
            <tr>
              {selectable ? (
                <th className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-800 px-3 py-2 text-left">
                  <input
                    type="checkbox"
                    checked={isAllSelected}
                    onChange={toggleAll}
                    className="h-3.5 w-3.5 rounded border-slate-300 bg-white dark:bg-slate-700 dark:border-slate-600"
                  />
                </th>
              ) : null}
              {columns.map((column) => (
                <th
                  key={column.key}
                  className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-800 group border-b border-slate-200 dark:border-slate-800 px-3 py-2 text-left text-[12px] font-semibold text-slate-500 dark:text-slate-400"
                >
                  <div className="relative flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => handleSort(column.key, column.sortable !== false)}
                      className={clsx(
                        "flex items-center gap-1 transition hover:text-slate-900 dark:hover:text-slate-100",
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
                            "rounded p-0.5 transition-colors hover:bg-slate-200 dark:hover:bg-slate-700",
                            isFilterActive(column.key) ? "text-brand-600 dark:text-brand-300" : "text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300"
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
          <tbody className="bg-white dark:bg-slate-900">
            {!filteredRows.length ? (
              <tr>
                <td colSpan={columns.length + (selectable ? 1 : 0)} className="py-12">
                  <EmptyState title={emptyTitle} description={emptyDescription} />
                </td>
              </tr>
            ) : (
              filteredRows.map((row, idx) => {
                const key = row[rowKey];
                return (
                  <tr
                    key={key}
                    onClick={onRowClick ? (e) => {
                      if (e.target.closest('button') || e.target.closest('a') || e.target.closest('input')) return;
                      onRowClick(row);
                    } : undefined}
                    className={clsx(
                      "transition-colors hover:bg-slate-100 dark:hover:bg-slate-800/80",
                      onRowClick && "cursor-pointer",
                      idx % 2 === 0 ? "bg-white dark:bg-slate-900" : "bg-slate-50/50 dark:bg-slate-800/30",
                      rowClassName && rowClassName(row)
                    )}
                  >
                    {selectable ? (
                      <td className="border-b border-slate-100 dark:border-slate-800/50 px-3 py-2 align-top">
                        <input
                          type="checkbox"
                          checked={selectedRows.includes(key)}
                          onChange={() => toggleRow(key)}
                          className="h-3.5 w-3.5 rounded border-slate-300 bg-white dark:bg-slate-700 dark:border-slate-600"
                        />
                      </td>
                    ) : null}
                    {columns.map((column) => (
                      <td key={`${key}-${column.key}`} className="border-b border-slate-100 dark:border-slate-800/50 px-3 py-2 align-top text-[12px] text-slate-700 dark:text-slate-300">
                        {column.render ? column.render(row[column.key], row) : row[column.key]}
                      </td>
                    ))}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default DataTable;
