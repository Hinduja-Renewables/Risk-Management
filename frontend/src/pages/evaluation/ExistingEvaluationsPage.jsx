import { useEffect, useMemo, useState, useRef } from 'react';
import { Link } from 'react-router-dom';
import * as XLSX from 'xlsx';
import PageTitleBar from '../../components/common/PageTitleBar';
import SectionCard from '../../components/common/SectionCard';
import Skeleton from '../../components/common/Skeleton';
import { fetchEvaluations, createEvaluation } from '../../services/evaluationService';
import { useAuth } from '../../contexts/AuthContext';
import { useUi } from '../../contexts/UiContext';
import { useToast } from '../../contexts/ToastContext';
import { DIMENSIONS, SCORE_MAPPING } from '../../constants/evaluationData';
import { ROUTES } from '../../constants/routes';
import { Search, Download, Filter, Eye, Upload, ArrowUpDown, ArrowUp, ArrowDown, Trash2, Edit } from 'lucide-react';
import AdminPasswordModal from '../../components/common/AdminPasswordModal';
import { deleteEvaluation } from '../../services/evaluationService';
// ─── Excel-style dimension header colors ────────────────────────────────────
const DIMENSION_HEADER_COLORS = {
  economic_impact: { bg: '#dbeafe', text: '#1e40af', darkBg: '#1e3a5f', darkText: '#93c5fd' },
  strategic_impact: { bg: '#ede9fe', text: '#5b21b6', darkBg: '#3b1f6e', darkText: '#c4b5fd' },
  organizational_impact: { bg: '#ccfbf1', text: '#0f766e', darkBg: '#134e4a', darkText: '#5eead4' },
  domain_expertise: { bg: '#ffedd5', text: '#c2410c', darkBg: '#5c2d0e', darkText: '#fdba74' },
};

const DeltaBadge = ({ delta }) => {
  if (delta === 0) return <span className="inline-flex items-center rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">0</span>;
  if (Math.abs(delta) === 1) return <span className="inline-flex items-center rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">{delta > 0 ? `+${delta}` : delta}</span>;
  return <span className="inline-flex items-center rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-700 dark:bg-rose-900/30 dark:text-rose-400">{delta > 0 ? `+${delta}` : delta}</span>;
};

const IsEqualBadge = ({ value }) => (
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${value ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400' : 'bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-400'}`}>
    {value ? 'Yes' : 'No'}
  </span>
);

const ScoreCell = ({ score }) => {
  let bg = '';
  if (score >= 4) bg = 'bg-emerald-50 dark:bg-emerald-950/20';
  else if (score <= 2) bg = 'bg-rose-50 dark:bg-rose-950/20';
  return <td className={`px-2 py-2 text-center text-[12px] font-medium ${bg}`}>{score}</td>;
};

const ExistingEvaluationsPage = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState(0);
  const fileInputRef = useRef(null);
  const { darkMode } = useUi();
  const { pushToast } = useToast();
  const [evaluations, setEvaluations] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterDept, setFilterDept] = useState('');
  const [filterGrade, setFilterGrade] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'id', direction: 'desc' });
  const [deleteId, setDeleteId] = useState(null);
  const [deleteName, setDeleteName] = useState('');

  useEffect(() => {
    let mounted = true;
    fetchEvaluations()
      .then((data) => {
        if (mounted) {
          setEvaluations(Array.isArray(data) ? data : []);
          setLoading(false);
        }
      })
      .catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, []);

  const requestSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const departments = useMemo(() => [...new Set(evaluations.map((e) => e.department))].sort(), [evaluations]);
  const grades = useMemo(() => [...new Set(evaluations.map((e) => e.currentGrade))].sort(), [evaluations]);

  const filtered = useMemo(() => {
    let result = [...evaluations];
    
    // Filtering
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      result = result.filter((e) =>
        e.employeeName?.toLowerCase().includes(term) ||
        e.role?.toLowerCase().includes(term) ||
        String(e.employeeId).includes(term)
      );
    }
    if (filterDept) result = result.filter((e) => e.department === filterDept);
    if (filterGrade) result = result.filter((e) => e.currentGrade === filterGrade);

    // Sorting
    if (sortConfig.key) {
      result.sort((a, b) => {
        let aVal = a[sortConfig.key];
        let bVal = b[sortConfig.key];

        // Handle nested scores
        if (sortConfig.key.includes('.')) {
          const parts = sortConfig.key.split('.');
          aVal = a[parts[0]]?.[parts[1]];
          bVal = b[parts[0]]?.[parts[1]];
        }

        if (aVal === bVal) return 0;
        if (aVal === null || aVal === undefined) return 1;
        if (bVal === null || bVal === undefined) return -1;

        if (typeof aVal === 'string') {
          return sortConfig.direction === 'asc' 
            ? aVal.localeCompare(bVal) 
            : bVal.localeCompare(aVal);
        }

        return sortConfig.direction === 'asc' 
          ? aVal - bVal 
          : bVal - aVal;
      });
    }

    return result;
  }, [evaluations, searchTerm, filterDept, filterGrade, sortConfig]);

  const SortIcon = ({ columnKey }) => {
    if (sortConfig.key !== columnKey) return <ArrowUpDown size={10} className="ml-1 opacity-20" />;
    return sortConfig.direction === 'asc' 
      ? <ArrowUp size={10} className="ml-1 text-emerald-500" /> 
      : <ArrowDown size={10} className="ml-1 text-emerald-500" />;
  };

  const handleExport = () => {
    // Build CSV
    const headers = [
      'Sr No', 'Employee ID', 'Employee Name', 'Designation', 'Current Grade', 'Function', 'Role',
      'Is Equal', 'Suggested Grade', 'Delta', 'Total Score',
      ...DIMENSIONS.flatMap((d) => d.subDimensions.map((s) => s.label)),
    ];
    const rows = filtered.map((e, i) => [
      i + 1, e.employeeId, e.employeeName, e.designation, e.currentGrade, e.department, e.role,
      e.isEqual ? 'TRUE' : 'FALSE', e.suggestedGrade, e.delta, e.totalScore,
      ...DIMENSIONS.flatMap((d) => d.subDimensions.map((s) => e.scores?.[s.key] || '')),
    ]);
    const csv = [headers, ...rows].map((r) => r.map((c) => `"${c}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'job_evaluations.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    setImporting(true);
    const reader = new FileReader();
    reader.onload = async (evt) => {
      try {
        const data = new Uint8Array(evt.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const sheetName = workbook.SheetNames[0];
        const sheet = workbook.Sheets[sheetName];

        // Parse treating row index 2 (Row 3 'Sr No') as header
        const jsonRows = XLSX.utils.sheet_to_json(sheet, { header: 2, range: 2 });
        
        const validRows = jsonRows.filter(r => r['Employee Name'] && r['Current Grade']);
        const total = validRows.length || 1; // Prevent div by zero
        setImportProgress(0);

        let importedCount = 0;
        let failedCount = 0;

        for (let i = 0; i < validRows.length; i++) {
          const row = validRows[i];
          
          const payload = {
            employeeName: row['Employee Name'],
            employeeId: String(row['Employee ID'] || '').replace(/\.0$/, '').trim(),
            department: row['Function'] || '',
            designation: row['Designation'] || '',
            role: row['Role'] || '',
            currentGrade: String(row['Current Grade']),
            scores: {
               capital_spending_authority: Number(row['Capital Spending Authority'] || 0),
               operating_value_control: Number(row['Operating Value Control'] || 0),
               risk_authority: Number(row['Risk Authority'] || 0),
               asset_value_influence: Number(row['Asset Value Influence'] || 0),
               financial: Number(row['Financial'] || 0),
               strategic: Number(row['Strategic'] || 0),
               ambiguity_dealing: Number(row['Ambiguity Dealing'] || 0),
               time_horizon_impact: Number(row['Time Horizon of Impact'] || 0),
               direct_span: Number(row['Direct Span'] || 0),
               indirect_workforce_influence: Number(row['Indirect Workforce Influence'] || 0),
               cross_functional_dependency: Number(row['Cross-Functional Dependency'] || 0),
               geographic_asset_scope: Number(row['Geographic/Asset Scope'] || 0),
               renewable_technical_depth: Number(row['Renewable Technical Depth'] || 0),
               regulatory_policy_expertise: Number(row['Regulatory & Policy Expertise'] || 0),
               commercial_expertise: Number(row['Commercial Expertise'] || 0),
               market_scarcity: Number(row['Market Scarcity'] || 0)
            }
          };

          try {
            await createEvaluation(payload);
            importedCount++;
          } catch (err) {
            failedCount++;
          }
          
          setImportProgress(Math.round(((i + 1) / total) * 100));
        }
        
        pushToast('success', `Import complete. ${importedCount} added.` + (failedCount > 0 ? ` ${failedCount} failed.` : ''));
        
        // Refresh grid
        const newData = await fetchEvaluations();
        setEvaluations(Array.isArray(newData) ? newData : []);
        
      } catch (err) {
        pushToast('error', 'Failed to parse Excel file format.');
      } finally {
        setTimeout(() => {
          setImporting(false);
          setImportProgress(0);
        }, 800); // Wait a bit before hiding to show 100%
        if (fileInputRef.current) fileInputRef.current.value = '';
      }
    };
    reader.readAsArrayBuffer(file);
  };

  const handleDelete = async (password) => {
    if (!deleteId) return;
    await deleteEvaluation(deleteId, password);
    pushToast('success', 'Evaluation deleted successfully');
    setEvaluations(evaluations.filter(e => e.id !== deleteId));
    setDeleteId(null);
    setDeleteName('');
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-14" />
        <Skeleton className="h-10" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <PageTitleBar
        title="Existing Evaluations"
        rightNode={
          <div className="flex items-center gap-2">
            {(user?.isCEO || user?.permissions?.['Evaluations']?.edit) && (
              <>
                <Link to={ROUTES.START_EVALUATION} className="btn-primary" id="new-evaluation-btn">
                  + New Evaluation
                </Link>
                <input 
                  type="file" 
                  accept=".xlsx,.xls" 
                  ref={fileInputRef} 
                  className="hidden" 
                  onChange={handleImport} 
                />
                <button 
                  type="button" 
                  className="btn-secondary" 
                  onClick={() => fileInputRef.current?.click()} 
                  disabled={importing}
                  id="import-btn"
                >
                  <Upload size={13} className={importing ? 'animate-bounce' : ''} />
                  {importing ? 'Importing...' : 'Upload Excel'}
                </button>
              </>
            )}
            <button type="button" className="btn-secondary" onClick={handleExport} id="export-btn">
              <Download size={13} /> Export CSV
            </button>
          </div>
        }
      />

      <AdminPasswordModal
        isOpen={!!deleteId}
        onClose={() => { setDeleteId(null); setDeleteName(''); }}
        onConfirm={handleDelete}
        title="Delete Evaluation"
        message={`Are you sure you want to delete the evaluation for ${deleteName}? This action cannot be undone and requires admin authorization.`}
      />

      {/* Progress Bar */}
      {importing && (
        <div className="panel p-3">
          <div className="flex justify-between items-center text-[12px] mb-1.5 font-semibold text-enterprise-muted">
            <span className="flex items-center gap-2">
              <Upload size={12} className="animate-pulse text-emerald-500" />
              Importing Evaluations...
            </span>
            <span>{importProgress}%</span>
          </div>
          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
            <div 
              className="h-full bg-emerald-500 transition-all duration-300" 
              style={{ width: `${importProgress}%` }} 
            />
          </div>
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-wrap gap-2 items-center" id="evaluation-filters">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-enterprise-muted" />
          <input
            className="field-input pl-8"
            placeholder="Search by name, role, or ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            id="search-evaluations"
          />
        </div>
        <select className="field-input w-auto min-w-[140px]" value={filterDept} onChange={(e) => setFilterDept(e.target.value)} id="filter-department">
          <option value="">All Departments</option>
          {departments.map((d) => <option key={d} value={d}>{d}</option>)}
        </select>
        <select className="field-input w-auto min-w-[110px]" value={filterGrade} onChange={(e) => setFilterGrade(e.target.value)} id="filter-grade">
          <option value="">All Grades</option>
          {grades.map((g) => <option key={g} value={g}>{g}</option>)}
        </select>
        <span className="text-[12px] text-enterprise-muted">{filtered.length} of {evaluations.length} results</span>
      </div>

      {/* Table */}
      <div className="panel overflow-hidden" id="evaluations-table">
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              {/* Dimension Group Header Row */}
              <tr>
                <th colSpan={3} className="sticky left-0 z-20 border-b border-r border-enterprise-line bg-slate-100 dark:bg-slate-800 px-2 py-1.5" style={{ left: 0 }}></th>
                <th colSpan={8} className="border-b border-r border-enterprise-line bg-slate-100 dark:bg-slate-800 px-2 py-1.5"></th>
                {DIMENSIONS.map((dim) => {
                  const colors = DIMENSION_HEADER_COLORS[dim.key];
                  return (
                    <th
                      key={dim.key}
                      colSpan={dim.subDimensions.length}
                      className="border-b border-r border-enterprise-line px-2 py-2 text-center text-[11px] font-bold uppercase tracking-wider"
                      style={{ 
                        backgroundColor: darkMode ? colors.darkBg : colors.bg, 
                        color: darkMode ? colors.darkText : colors.text 
                      }}
                    >
                      {dim.label} ({(dim.weight * 100).toFixed(0)}%)
                    </th>
                  );
                })}
              </tr>
              {/* Column Header Row */}
              <tr className="bg-slate-50 dark:bg-slate-800/80">
                <th className="sticky left-0 z-20 bg-slate-50 dark:bg-slate-800 border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 w-[60px] min-w-[60px]" style={{ left: 0 }} onClick={() => requestSort('id')}>
                  <div className="flex items-center">
                    Sr No <SortIcon columnKey="id" />
                  </div>
                </th>
                <th className="sticky left-[60px] z-20 bg-slate-50 dark:bg-slate-800 border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700 w-[100px] min-w-[100px]" style={{ left: '60px' }} onClick={() => requestSort('employeeId')}>
                  <div className="flex items-center">
                    Employee ID <SortIcon columnKey="employeeId" />
                  </div>
                </th>
                <th className="sticky left-[160px] z-20 bg-slate-50 dark:bg-slate-800 border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap min-w-[180px] w-[180px] cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" style={{ left: '160px' }} onClick={() => requestSort('employeeName')}>
                  <div className="flex items-center">
                    Employee Name <SortIcon columnKey="employeeName" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('designation')}>
                  <div className="flex items-center">
                    Designation <SortIcon columnKey="designation" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-center font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('currentGrade')}>
                  <div className="flex items-center justify-center">
                    Current Grade <SortIcon columnKey="currentGrade" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('department')}>
                  <div className="flex items-center">
                    Function <SortIcon columnKey="department" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-muted whitespace-nowrap min-w-[120px] cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('role')}>
                  <div className="flex items-center">
                    Role <SortIcon columnKey="role" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-center font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('isEqual')}>
                  <div className="flex items-center justify-center">
                    Is Equal <SortIcon columnKey="isEqual" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-center font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('suggestedGrade')}>
                  <div className="flex items-center justify-center">
                    Suggested Grade <SortIcon columnKey="suggestedGrade" />
                  </div>
                </th>
                <th className="border-b border-r border-enterprise-line px-2 py-2 text-center font-semibold text-enterprise-muted whitespace-nowrap cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-700" onClick={() => requestSort('delta')}>
                  <div className="flex items-center justify-center">
                    Delta <SortIcon columnKey="delta" />
                  </div>
                </th>
                <th 
                  className="border-b border-r border-enterprise-line px-2 py-2 text-center font-bold whitespace-nowrap cursor-pointer hover:opacity-80" 
                  style={{ 
                    backgroundColor: darkMode ? '#064e3b' : '#d1fae5', 
                    color: darkMode ? '#a7f3d0' : '#065f46' 
                  }}
                  onClick={() => requestSort('totalScore')}
                >
                  <div className="flex items-center justify-center">
                    Total Score <SortIcon columnKey="totalScore" />
                  </div>
                </th>
                {DIMENSIONS.flatMap((dim) =>
                  dim.subDimensions.map((sub) => {
                    const colors = DIMENSION_HEADER_COLORS[dim.key];
                    const sortKey = `scores.${sub.key}`;
                    return (
                      <th
                        key={sub.key}
                        className="border-b border-r border-enterprise-line px-2 py-2 text-center font-semibold whitespace-nowrap cursor-pointer hover:opacity-80"
                        style={{ 
                          backgroundColor: darkMode ? `${colors.darkBg}cc` : `${colors.bg}88`, 
                          color: darkMode ? colors.darkText : colors.text 
                        }}
                        title={sub.label}
                        onClick={() => requestSort(sortKey)}
                      >
                        <div className="flex items-center justify-center">
                          {sub.label.length > 16 ? sub.label.slice(0, 14) + '…' : sub.label}
                          <SortIcon columnKey={sortKey} />
                        </div>
                      </th>
                    );
                  })
                )}
                <th className="border-b border-enterprise-line px-2 py-2 text-center font-semibold text-enterprise-muted whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={28} className="px-4 py-8 text-center text-[12px] text-enterprise-muted">
                    No evaluations found.
                  </td>
                </tr>
              )}
              {filtered.map((evaluation, index) => (
                <tr key={evaluation.id} className="group border-b border-enterprise-line hover:bg-slate-100/80 dark:hover:bg-slate-800/60 transition-colors">
                  <td className="sticky left-0 z-10 bg-white dark:bg-slate-900 border-r border-enterprise-line px-2 py-2 text-center font-medium w-[60px] min-w-[60px] group-hover:bg-slate-100 dark:group-hover:bg-slate-800" style={{ left: 0 }}>{index + 1}</td>
                  <td className="sticky left-[60px] z-10 bg-white dark:bg-slate-900 border-r border-enterprise-line px-2 py-2 text-left w-[100px] min-w-[100px] group-hover:bg-slate-100 dark:group-hover:bg-slate-800" style={{ left: '60px' }}>{evaluation.employeeId}</td>
                  <td className="sticky left-[160px] z-10 bg-white dark:bg-slate-900 border-r border-enterprise-line px-2 py-2 text-left font-semibold text-enterprise-text whitespace-nowrap w-[180px] min-w-[180px] group-hover:bg-slate-100 dark:group-hover:bg-slate-800" style={{ left: '160px' }}>
                    <Link 
                      to={ROUTES.EVALUATION_DETAIL.replace(':id', evaluation.id)} 
                      className="hover:text-emerald-600 hover:underline transition-all"
                    >
                      {evaluation.employeeName}
                    </Link>
                  </td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-left whitespace-nowrap">{evaluation.designation}</td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-center">
                    <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-bold dark:bg-slate-700">{evaluation.currentGrade}</span>
                  </td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-left whitespace-nowrap">{evaluation.department}</td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-left whitespace-nowrap">{evaluation.role}</td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-center"><IsEqualBadge value={evaluation.isEqual} /></td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-center">
                    <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300">{evaluation.suggestedGrade}</span>
                  </td>
                  <td className="border-r border-enterprise-line px-2 py-2 text-center"><DeltaBadge delta={evaluation.delta} /></td>
                  <td 
                    className="border-r border-enterprise-line px-2 py-2 text-center font-bold text-[12px]" 
                    style={{ 
                      backgroundColor: darkMode ? '#064e3b' : '#d1fae5', 
                      color: darkMode ? '#a7f3d0' : '#065f46' 
                    }}
                  >
                    {evaluation.totalScore}
                  </td>
                  {DIMENSIONS.flatMap((dim) =>
                    dim.subDimensions.map((sub) => (
                      <ScoreCell key={sub.key} score={evaluation.scores?.[sub.key] || 0} />
                    ))
                  )}
                  <td className="px-2 py-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      <Link
                        to={ROUTES.EVALUATION_DETAIL.replace(':id', evaluation.id)}
                        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-semibold text-emerald-600 transition hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/30"
                        id={`view-details-${evaluation.id}`}
                        title="View Details"
                      >
                        <Eye size={12} />
                      </Link>
                      <Link
                        to={`/evaluation/edit/${evaluation.id}`}
                        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-semibold text-blue-600 transition hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30"
                        id={`edit-eval-${evaluation.id}`}
                        title="Edit Evaluation"
                      >
                        <Edit size={12} />
                      </Link>
                      <button
                        type="button"
                        onClick={() => { setDeleteId(evaluation.id); setDeleteName(evaluation.employeeName); }}
                        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-1 text-[11px] font-semibold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/30"
                        id={`delete-eval-${evaluation.id}`}
                        title="Delete Evaluation"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

export default ExistingEvaluationsPage;
