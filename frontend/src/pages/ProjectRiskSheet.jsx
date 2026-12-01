import React, { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import DetailPageHeader from '../components/common/DetailPageHeader';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { isRemote, useLiveRefresh, useRealtime } from '../contexts/RealtimeContext';
import { Edit2, Trash2, X, ChevronRight, ChevronLeft, Save, Plus, AlertCircle, AlertTriangle, TrendingUp, TrendingDown, Minus, Paperclip, FileText, Download, ExternalLink, Check, ShieldCheck, Filter, ChevronDown, ChevronUp, Calendar, Search, Crown } from 'lucide-react';
import PageTitleBar from '../components/common/PageTitleBar';
import MultiSelect from '../components/common/MultiSelect';
import clsx from 'clsx';
import Modal from '../components/common/Modal';
import BulkEditModal from '../components/common/BulkEditModal';
import useIsDesktop from '../hooks/useIsDesktop';
import { loadXlsx } from '../utils/lazyXlsx';
import { matchesRiskFilters } from '../utils/riskFilters';
import { loadDocxPreview } from '../utils/lazyDocxPreview';

const CXO_EMAILS = new Set([
    'deepak.thakur@hindujarenewables.com',
    'shashikant.ranjan@hindujarenewables.com',
    'milan.kumar@hindujarenewables.com',
]);

const SpreadsheetPreview = ({ url }) => {
    const [html, setHtml] = useState(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setHtml(null);
        setError(false);
        (async () => {
            try {
                const [XLSX, res] = await Promise.all([
                    loadXlsx(),
                    axios.get(url, { responseType: 'arraybuffer' }),
                ]);
                const workbook = XLSX.read(res.data, { type: 'array' });
                const sheet = workbook.Sheets[workbook.SheetNames[0]];
                if (!cancelled) setHtml(XLSX.utils.sheet_to_html(sheet));
            } catch (e) {
                if (!cancelled) setError(true);
            }
        })();
        return () => { cancelled = true; };
    }, [url]);

    if (error) {
        return (
            <div className="text-center text-slate-500 dark:text-slate-400 p-8">
                <FileText size={32} className="mx-auto mb-3 opacity-40" />
                <p className="font-semibold">Couldn't preview this file.</p>
                <p className="text-sm mt-1">Use Download above to open it.</p>
            </div>
        );
    }
    if (!html) {
        return <div className="text-slate-400 text-sm">Loading preview...</div>;
    }
    return (
        <div
            className="w-full h-full overflow-auto bg-white rounded border border-slate-200 p-4 [&_table]:border-collapse [&_td]:border [&_td]:border-slate-200 [&_td]:px-2 [&_td]:py-1 [&_td]:text-sm [&_table]:text-slate-800"
            dangerouslySetInnerHTML={{ __html: html }}
        />
    );
};

const DocxPreview = ({ url }) => {
    const containerRef = useRef(null);
    const [error, setError] = useState(false);

    useEffect(() => {
        let cancelled = false;
        setError(false);
        (async () => {
            try {
                const [{ renderAsync }, res] = await Promise.all([
                    loadDocxPreview(),
                    axios.get(url, { responseType: 'blob' }),
                ]);
                if (cancelled || !containerRef.current) return;
                containerRef.current.innerHTML = '';
                await renderAsync(res.data, containerRef.current, undefined, { ignoreLastRenderedPageBreak: true });
            } catch (e) {
                if (!cancelled) setError(true);
            }
        })();
        return () => { cancelled = true; };
    }, [url]);

    if (error) {
        return (
            <div className="text-center text-slate-500 dark:text-slate-400 p-8">
                <FileText size={32} className="mx-auto mb-3 opacity-40" />
                <p className="font-semibold">Couldn't preview this file.</p>
                <p className="text-sm mt-1">Use Download above to open it.</p>
            </div>
        );
    }
    return <div ref={containerRef} className="w-full h-full overflow-auto bg-white rounded" />;
};

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'rose', editable, inputType, rawValue, onSave, footer }) => {
    const [editing, setEditing] = React.useState(false);
    const [inputVal, setInputVal] = React.useState('');
    const themes = {
      rose: { bg: 'bg-[#fef2f2]', icon: 'text-[#ef4444]', hover: 'hover:border-rose-400' },
      emerald: { bg: 'bg-[#f0fdf4]', icon: 'text-[#10b981]', hover: 'hover:border-emerald-400' },
      blue: { bg: 'bg-[#eff6ff]', icon: 'text-[#3b82f6]', hover: 'hover:border-blue-400' },
      amber: { bg: 'bg-[#fffbeb]', icon: 'text-[#f59e0b]', hover: 'hover:border-amber-400' },
      indigo: { bg: 'bg-[#eef2ff]', icon: 'text-[#6366f1]', hover: 'hover:border-indigo-400' },
    };
    const style = themes[theme] || themes.rose;

    const handleClick = () => {
      if (!editable) return;
      setInputVal(rawValue || '');
      setEditing(true);
    };

    // Commit on blur/Enter, not on every change: scrolling the native picker through
    // months fires change with a carried-over day (30 Nov -> 30 Dec) and saved it instantly.
    const commit = async () => {
      setEditing(false);
      if (inputVal === (rawValue || '')) return;
      try { await onSave?.(inputVal); } catch {}
    };
  
    return (
      <div className={clsx(
        "bg-white dark:bg-slate-900 rounded-2xl px-3 py-3 sm:px-5 sm:py-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] border border-enterprise-line flex flex-col min-h-[110px] sm:min-h-[130px] relative group/kpi",
        // Lifts and picks up its icon's colour on hover.
        "transition-all duration-300 hover:shadow-lg hover:scale-[1.02]",
        style.hover
      )}>
        <div className="flex justify-between items-start mb-1 gap-1.5">
          <h4 className="text-[12px] sm:text-[14px] font-normal text-[#64748b] leading-[1.3] max-w-[140px] pt-1">
            {label}
          </h4>
          {Icon && (
            <div className={clsx("p-1.5 sm:p-2.5 rounded-[10px] sm:rounded-[12px] shrink-0", style.bg, style.icon)}>
              <Icon size={16} strokeWidth={2.5} />
            </div>
          )}
        </div>

        <div className="mt-auto">
          {editing ? (
            <input
              type={inputType || 'text'}
              autoFocus
              value={inputVal}
              onChange={e => setInputVal(e.target.value)}
              onBlur={commit}
              onKeyDown={e => {
                if (e.key === 'Enter') e.currentTarget.blur();
                if (e.key === 'Escape') { setInputVal(rawValue || ''); setEditing(false); }
              }}
              className="text-[16px] sm:text-[18px] font-bold text-[#1e293b] dark:text-white bg-transparent border-b-2 border-blue-500 outline-none w-full mb-2 leading-tight"
            />
          ) : (
            <p
              onClick={handleClick}
              className={clsx(
                "text-[20px] sm:text-[28px] font-bold text-[#1e293b] dark:text-white leading-tight mb-2",
                editable && "cursor-pointer hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
              )}
            >
              {value}
              {editable && (
                <Edit2 size={12} className="inline ml-2 opacity-0 group-hover/kpi:opacity-40 transition-opacity -mt-1" />
              )}
            </p>
          )}
          {sub && (
            <p className="text-[12px] font-medium text-[#065f46] truncate">
              {sub}
            </p>
          )}
          {footer}
        </div>
      </div>
    );
  };

const RiskHeatmap = ({ risks }) => {
    // Initialize 5x5 grid with arrays to store risks
    const grid = Array(5).fill(0).map(() => Array(5).fill(0).map(() => []));
    
    risks.forEach(r => {
        const l = Math.min(5, Math.max(1, Math.round(r.likelihood))) - 1;
        const i = Math.min(5, Math.max(1, Math.round(r.impact))) - 1;
        grid[l][i].push(r);
    });

    const getColor = (l, i) => {
        const score = (l + 1) * (i + 1);
        if (score >= 20) return 'bg-rose-600 dark:bg-rose-700 text-white';
        if (score >= 13) return 'bg-red-500 dark:bg-red-600 text-white';
        if (score >= 7) return 'bg-amber-500 dark:bg-amber-600 text-white';
        return 'bg-emerald-500 dark:bg-emerald-600 text-white';
    };


    return (
        <div className="flex flex-col items-center p-6">
            <div className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-6">
                Likelihood vs Impact Heatmap
            </div>
            <div className="grid grid-cols-6 gap-2.5 w-full max-w-xl aspect-square text-xs">
                {/* Empty top-left */}
                <div className="flex items-center justify-center font-bold text-slate-400 dark:text-slate-500">L \ I</div>
                {/* Impact Headers */}
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center justify-center font-bold text-slate-600 dark:text-slate-300">I-{i}</div>
                ))}
                {/* Rows for Likelihood (5 down to 1) */}
                {[5, 4, 3, 2, 1].map((l) => (
                    <React.Fragment key={l}>
                        <div className="flex items-center justify-center font-bold text-slate-600 dark:text-slate-300">L-{l}</div>
                        {[1, 2, 3, 4, 5].map((i) => {
                            const cellRisks = grid[l-1][i-1];
                            const count = cellRisks.length;
                            
                            // Calculate averages for subtext
                            const avgScore = count > 0 
                                ? (cellRisks.reduce((acc, r) => acc + Number(r.risk_score), 0) / count).toFixed(1)
                                : null;
                            const avgWeight = count > 0
                                ? (cellRisks.reduce((acc, r) => acc + Number(r.weightage), 0) / count).toFixed(2)
                                : null;

                            return (
                                <div 
                                    key={i} 
                                    className={clsx(
                                        "aspect-square flex flex-col items-center justify-center font-black rounded-lg transition-all border relative group cursor-help p-1.5",
                                        count > 0 
                                            ? clsx(getColor(l-1, i-1), "border-white/20 shadow-md scale-[1.02]") 
                                            : 'bg-slate-50 dark:bg-slate-800/80 text-slate-400 dark:text-slate-400 border-slate-200 dark:border-slate-700/70 hover:bg-slate-100 dark:hover:bg-slate-800'
                                    )}
                                >
                                    <span className={clsx("text-2xl font-black leading-none", count === 0 && "text-slate-400 dark:text-slate-400")}>
                                        {count}
                                    </span>
                                    {count > 0 ? (
                                        <div className="flex flex-col items-center leading-tight mt-1 text-center">
                                            <span className="text-[10px] font-extrabold text-white drop-shadow-xs">
                                                {avgScore} Score
                                            </span>
                                            <span className="text-[9px] font-bold text-white/95 mt-0.5">
                                                WC: {avgWeight}
                                            </span>
                                        </div>
                                    ) : (
                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-400 mt-1">
                                            Score {l * i}
                                        </span>
                                    )}

                                    {/* Tooltip */}
                                    {count > 0 && (
                                        <div className={clsx(
                                            "absolute z-[100] left-1/2 -translate-x-1/2 hidden group-hover:block w-72 animate-fade-in",
                                            l >= 4 ? "top-full mt-1 pt-1" : "bottom-full mb-1 pb-1"
                                        )}>
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-2xl rounded-xl p-3.5 text-left pointer-events-auto">
                                                <div className="flex justify-between items-center mb-2.5 border-b border-slate-100 dark:border-slate-800 pb-2">
                                                    <span className="font-bold text-slate-600 dark:text-slate-300 text-xs">{count} {count === 1 ? 'risk' : 'risks'} at L-{l} I-{i}</span>
                                                    <span className="font-extrabold text-blue-600 dark:text-blue-400 text-xs bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-100 dark:border-blue-800/40">Base: {l*i}</span>
                                                </div>
                                                <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200 dark:scrollbar-thumb-slate-700">
                                                    {cellRisks.map((risk, idx) => {
                                                        const riskName = (typeof risk.sub_risk_details === 'object' ? risk.sub_risk_details?.name : risk.sub_risk_details) || risk.sub_risk_name || risk.risk_title || 'Risk Entry';
                                                        return (
                                                            <div key={idx} className="flex flex-col gap-1 border-l-2 border-blue-500 pl-2.5">
                                                                <div className="text-xs font-bold text-slate-900 dark:text-white leading-tight" title={riskName}>
                                                                    {riskName}
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-xs font-black text-blue-600 dark:text-blue-400">{Number(risk.risk_score).toFixed(1)}</span>
                                                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">Weightage {Number(risk.weightage).toFixed(2)}</span>
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                                {/* Arrow */}
                                                <div className={clsx(
                                                    "absolute left-1/2 -translate-x-1/2 border-[6px] border-transparent drop-shadow-sm",
                                                    l >= 4 
                                                        ? "bottom-full border-b-white dark:border-b-slate-900" 
                                                        : "top-full border-t-white dark:border-t-slate-900"
                                                )}></div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </React.Fragment>
                ))}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-4 mt-6 text-xs font-bold text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 bg-emerald-500 rounded-sm shadow-xs"></div> Low (&lt; 2.0)</div>
                <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 bg-amber-400 rounded-sm shadow-xs"></div> Medium (2.0 - 2.7)</div>
                <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 bg-orange-500 rounded-sm shadow-xs"></div> High (2.8 - 3.4)</div>
                <div className="flex items-center gap-1.5"><div className="w-3.5 h-3.5 bg-rose-600 rounded-sm shadow-xs"></div> Critical (&gt;= 3.5)</div>
            </div>
        </div>
    );
};

const MonthPicker = ({ value, onChange, liveLabel = 'Current Live Risks' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef(null);

  const date = value ? new Date(value + '-01') : new Date();
  const [currentYear, setCurrentYear] = useState(date.getFullYear());

  useEffect(() => {
    if (value) {
      const parsedYear = new Date(value + '-01').getFullYear();
      setCurrentYear(parsedYear);
    }
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const months = [
    { label: 'Jan', value: '01' },
    { label: 'Feb', value: '02' },
    { label: 'Mar', value: '03' },
    { label: 'Apr', value: '04' },
    { label: 'May', value: '05' },
    { label: 'Jun', value: '06' },
    { label: 'Jul', value: '07' },
    { label: 'Aug', value: '08' },
    { label: 'Sep', value: '09' },
    { label: 'Oct', value: '10' },
    { label: 'Nov', value: '11' },
    { label: 'Dec', value: '12' },
  ];

  const handleMonthSelect = (monthVal) => {
    const formatted = `${currentYear}-${monthVal}`;
    onChange(formatted);
    setIsOpen(false);
  };

  const getDisplayLabel = () => {
    if (!value) return liveLabel;
    const [year, mIndex] = value.split('-');
    const mName = months[parseInt(mIndex) - 1]?.label || '';
    return `${mName} ${year}`;
  };

  const [selectedY, selectedM] = value ? value.split('-') : ['', ''];

  return (
    <div className="relative inline-block" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between px-3 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-md shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 transition-all text-xs font-bold text-slate-700 dark:text-slate-200 min-w-[150px]"
      >
        <span className="flex items-center gap-1.5">
          <Calendar size={13} className="text-slate-400 dark:text-slate-500" />
          <span>{getDisplayLabel()}</span>
        </span>
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-1.5 z-[999] w-60 p-3.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl animate-fade-in">
          {value && (
            <button 
              type="button" 
              onClick={() => { onChange(''); setIsOpen(false); }}
              className="w-full mb-3 py-1.5 text-[10px] font-black rounded-lg text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-950/20 hover:bg-blue-100/50 transition-all"
            >
              Show Active Live Risks
            </button>
          )}
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev - 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronLeft size={14} className="text-slate-600 dark:text-slate-400" />
            </button>
            <span className="text-xs font-black text-slate-800 dark:text-white">{currentYear}</span>
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev + 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronRight size={14} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {months.map((m) => {
              const isSelected = selectedY === currentYear.toString() && selectedM === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => handleMonthSelect(m.value)}
                  className={`py-1.5 text-[10px] font-bold rounded-md transition-all duration-150 ${
                    isSelected
                      ? 'bg-blue-500 text-white shadow-md shadow-blue-500/10'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

const ProjectRiskSheet = () => {
    const { id, riskId: routeRiskId } = useParams();
    const [searchParams] = useSearchParams();
    const highlightRiskId = searchParams.get('highlight');
    const navigate = useNavigate();
    const location = useLocation();
    const isEditRoute = location.pathname.endsWith('/edit');
    const isDesktop = useIsDesktop();
    // Desktop-only: view opens as a modal over the matrix instead of navigating
    // to the mobile subpage route.
    const [detailRisk, setDetailRisk] = useState(null);
    const { canView, canEditColumn, canEdit, canViewApprovals, canEditApprovals, canSystemApprove, canProjectApprove, getRiskAccess, getUserDepartmentId, getUserDepartmentIds, isPspApprover, user } = useAuth();
    const { pushToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [project, setProject] = useState(null);
    const [risks, setRisks] = useState([]);
    // Mirrors `risks` synchronously so a live refresh can diff old vs new
    // without waiting for a re-render.
    const risksRef = useRef([]);
    const [flashIds, setFlashIds] = useState(() => new Set());
    const { userId: myUserId } = useRealtime();
    const [categories, setCategories] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [roles, setRoles] = useState([]);
    const [ownerFormType, setOwnerFormType] = useState('department');
    const [pendingApprovals, setPendingApprovals] = useState([]);
    const [editingRisk, setEditingRisk] = useState(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedApproval, setSelectedApproval] = useState(null);
    const [isEditingApproval, setIsEditingApproval] = useState(false);
    const [approvalEditPayload, setApprovalEditPayload] = useState({});
    const [riskFormData, setRiskFormData] = useState({});
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [riskView, setRiskView] = useState('cards');
    const [bulkMode, setBulkMode] = useState(false);
    const [bulkSelected, setBulkSelected] = useState(() => new Set());
    const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
    const [bulkApplying, setBulkApplying] = useState(false);
    // Risk matrix filters. Empty array = no filter on that facet.
    const [intensityFilter, setIntensityFilter] = useState([]);
    const [scoreFilter, setScoreFilter] = useState([]);
    const [deptFilter, setDeptFilter] = useState([]);
    const [categoryFilter, setCategoryFilter] = useState([]);
    const [viewerUrl, setViewerUrl] = useState(null);
    const [escalateModal, setEscalateModal] = useState(null);
    const [escalateSending, setEscalateSending] = useState(false);
    const [escalateSearch, setEscalateSearch] = useState({ to: '', cc: '' });
    const [escalateDeptHeadsOnly, setEscalateDeptHeadsOnly] = useState(false);
    const [showDetails, setShowDetails] = useState(false);
    const [showAssessment, setShowAssessment] = useState(false);
    const [selectedMonth, setSelectedMonth] = useState('');
    const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
    const [rejectionApprovalId, setRejectionApprovalId] = useState(null);
    const [rejectionReason, setRejectionReason] = useState('');
    const [approvalNoteModalOpen, setApprovalNoteModalOpen] = useState(false);
    const [approvalNoteApprovalId, setApprovalNoteApprovalId] = useState(null);
    const [approvalNoteOverrides, setApprovalNoteOverrides] = useState(null);
    const [approvalNote, setApprovalNote] = useState('');
    const [selectedApprovalIds, setSelectedApprovalIds] = useState([]);
    const [bulkApproving, setBulkApproving] = useState(false);

    const [approvalForm, setApprovalForm] = useState({ likelihood: 1, impact: 1, weightage: '1' });
    const canSeeSystemApprovals = canSystemApprove() || user?.user?.is_superuser || isPspApprover();

    useEffect(() => {
        if (selectedApproval) {
            const payload = selectedApproval.payload || {};
            const current = selectedApproval.risk_entry_details || {};
            setApprovalForm({
                likelihood: payload.likelihood !== undefined ? parseInt(payload.likelihood) : (current.likelihood !== undefined ? parseInt(current.likelihood) : 1),
                impact: payload.impact !== undefined ? parseInt(payload.impact) : (current.impact !== undefined ? parseInt(current.impact) : 1),
                weightage: payload.weightage !== undefined ? Number(payload.weightage).toString() : (current.weightage !== undefined ? Number(current.weightage).toString() : '1'),
            });
            setApprovalEditPayload({ ...payload });
            setIsEditingApproval(false);
        } else {
            setApprovalForm({ likelihood: 1, impact: 1, weightage: '1' });
            setApprovalEditPayload({});
            setIsEditingApproval(false);
        }
    }, [selectedApproval]);

    const isFieldEdited = (field) => {
        if (!selectedApproval || !selectedApproval.payload) return false;
        if (selectedApproval.request_type === 'CREATE') return true;

        const proposed = selectedApproval.payload[field];
        const current = selectedApproval.risk_entry_details?.[field];

        if (Array.isArray(proposed) || Array.isArray(current)) {
            const proposedStr = JSON.stringify([...(proposed || [])].sort());
            const currentStr = JSON.stringify([...(current || [])].sort());
            return proposedStr !== currentStr;
        }

        if (proposed === undefined) return false;
        // Decimals come back from the API as "1.00" but are posted as "1" -- compare numerically.
        if (proposed !== '' && current !== '' && current != null && !isNaN(Number(proposed)) && !isNaN(Number(current))) {
            return Number(proposed) !== Number(current);
        }
        return String(proposed) !== String(current || '');
    };

    // Admin should see the complete row context for all proposed changes with edits highlighted.
    const showFullRiskRow = true;

    const riskAccess = getRiskAccess();
    const isProjectApprovalOnly = canProjectApprove() && !canSystemApprove();
    const isDeptLevel = riskAccess === 'department' || riskAccess === 'all_edit_own' || isProjectApprovalOnly;
    const userDepartmentIds = (getUserDepartmentIds() || []).map(String);
    const isOwnDepartmentRisk = (risk) => risk?.owner != null && userDepartmentIds.includes(String(risk.owner));
    // Whether the user can ever edit risks in this project at all (gates the Add button etc).
    const canEditRisks = !selectedMonth && (riskAccess === 'all' || riskAccess === 'department' || riskAccess === 'all_edit_own' || isProjectApprovalOnly);
    // Whether the user can edit this specific risk row. For 'department' and 'all_edit_own',
    // visibility includes cross-functional risks, but edits are restricted to risks owned
    // by the user's own department(s) -- cross-functional risks are view-only. Unowned risks
    // are open to any department until assigned (mirrors RiskEntryViewSet.perform_update).
    const isUnownedRisk = (risk) => risk?.owner == null && risk?.owner_role == null;
    const canEditRow = (risk) => canEditRisks && (
        (riskAccess !== 'department' && riskAccess !== 'all_edit_own') || isOwnDepartmentRisk(risk) || isUnownedRisk(risk)
    );
    const canEditRiskDetails = !selectedMonth && canEditApprovals();
    // Mirrors backend _maybe_ack_owner: only the owning department/role can vouch for a risk.
    const canAcknowledge = (risk) => canEditRisks && (
        isOwnDepartmentRisk(risk) || (risk?.owner_role != null && String(risk.owner_role) === String(user?.role))
    );
    const editCategory = categories.find((cat) => String(cat.id) === String(riskFormData.category_id));
    const editSubRisks = editCategory?.sub_risks || [];


    const fetchData = async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            // Build the risk retrieval promise based on whether a historical month is selected
            const riskPromise = selectedMonth
                ? axios.get(`/api/projects/history/?project=${id}&month=${selectedMonth}&latest=true`)
                : axios.get(`/api/risks/?project=${id}`);

            const [projRes, riskRes, catRes, deptRes, roleRes, approvalsRes] = await Promise.all([
                axios.get(`/api/projects/${id}/`),
                riskPromise,
                axios.get('/api/risk-categories/'),
                axios.get('/api/departments/'),
                axios.get('/api/roles/'),
                canViewApprovals() && !selectedMonth // Don't fetch pending approvals for historical view
                    ? axios.get(`/api/risk-change-requests/?project=${id}&status=PENDING`)
                    : Promise.resolve({ data: [] })
            ]);

            setProject(projRes.data);
            setCategories(catRes.data);
            setDepartments(deptRes.data);
            setRoles(roleRes.data);
            
            const pendingRequests = approvalsRes.data || [];
            const visiblePendingRequests = canSeeSystemApprovals
                ? pendingRequests
                : pendingRequests.filter((request) => request.request_type !== 'CREATE');
            setPendingApprovals(visiblePendingRequests);
            
            const pendingCreateRisks = canSeeSystemApprovals && !selectedMonth ? pendingRequests
                .filter((request) => request.request_type === 'CREATE')
                .map(buildPendingCreateRisk)
                .filter(Boolean) : [];

            const nextRisks = [];
            if (selectedMonth) {
                // Historical snapshots: map them to standard risk shape so they render seamlessly
                const mappedRisks = riskRes.data.map(snap => ({
                    id: snap.id,
                    isSnapshot: true,
                    project: snap.project,
                    sub_risk: snap.sub_risk,
                    sub_risk_details: snap.sub_risk_details,
                    category_name: snap.category_name,
                    description: snap.description || snap.sub_risk_details?.description || '-',
                    likelihood: snap.likelihood ?? '-',
                    impact: snap.impact ?? '-',
                    weightage: snap.weightage ?? '-',
                    risk_score: snap.risk_score,
                    justification: snap.justification,
                    mitigation_action: snap.mitigation_action,
                    owner_name: snap.owner_name || '-',
                    cross_function_department_names: snap.cross_function_department_names || [],
                    trend: snap.trend || 'stable'
                }));
                nextRisks.push(...mappedRisks);
            } else {
                nextRisks.push(...riskRes.data, ...pendingCreateRisks);
            }
            risksRef.current = nextRisks;
            setRisks(nextRisks);
            
            if (!silent) setLoading(false);
        } catch (err) {
            console.error("Failed to fetch project data", err);
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [id, selectedMonth]);

    // Keeps `editingRisk` (and the form it drives) in sync with the /edit route,
    // so the edit subpage works whether reached via the Edit button or a direct
    // link/refresh, and clears it once the user navigates away from /edit.
    useEffect(() => {
        if (isEditRoute && routeRiskId) {
            const risk = risks.find((r) => String(r.id) === routeRiskId);
            if (risk && editingRisk?.id !== risk.id) {
                openEditModal(risk);
            }
        } else if (!isEditRoute && editingRisk) {
            setEditingRisk(null);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [isEditRoute, routeRiskId, risks]);

    // Desktop: open as a modal over the matrix. Mobile: navigate to the subpage.
    const openRisk = (row) => {
        if (isDesktop) {
            setDetailRisk(row);
        } else {
            navigate(`/projects/${id}/risks/${row.id}`);
        }
    };

    const openEditForRisk = (risk) => {
        if (isDesktop) {
            setDetailRisk(null);
            openEditModal(risk);
        } else {
            navigate(`/projects/${id}/risks/${risk.id}/edit`);
        }
    };

    // Row shape the desktop detail modal (renderRiskDetailBody) and matrixRows
    // both need -- factored out so the ?highlight= auto-open effect below can
    // build the same shape for a single risk without waiting on matrixRows,
    // which is computed after this component's early loading/not-found returns
    // and so can't be touched from a hook.
    const toDetailRow = (risk, idx = 0) => {
        const proposed = risk.proposed_metrics || {};
        const score = Number(proposed.risk_score ?? risk.risk_score);
        const metrics = [];
        if (risk.mitigation_threshold !== null && risk.mitigation_threshold !== undefined) metrics.push(`Threshold: ${risk.mitigation_threshold}`);
        if (risk.mitigation_target !== null && risk.mitigation_target !== undefined) metrics.push(`Target: ${risk.mitigation_target}`);
        if (risk.mitigation_timeline) metrics.push(`By: ${new Date(risk.mitigation_timeline).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`);
        if (risk.mitigation_delta_measure !== null && risk.mitigation_delta_measure !== undefined) metrics.push(`Delta: ${risk.mitigation_delta_measure}%`);
        return {
            id: risk.id,
            s_no: idx + 1,
            category: risk.category_name || risk.sub_risk_details?.category_name || '',
            sub_risk: risk.sub_risk_details?.name || '',
            description: risk.description || '',
            owner: risk.owner_name || '',
            departments: (risk.cross_function_department_names || []).join(', ') || 'NA',
            likelihood: Number(proposed.likelihood ?? risk.likelihood),
            impact: Number(proposed.impact ?? risk.impact),
            weightage: Number(proposed.weightage ?? risk.weightage),
            score,
            intensity: score >= 3.5 ? 'Critical' : score >= 2.8 ? 'High' : score >= 2.0 ? 'Medium' : 'Low',
            justification: risk.justification || '',
            existing_control: risk.existing_control || '',
            mitigation_action: risk.mitigation_action || '',
            mitigation_metrics: metrics.join(' - '),
            impact_quantification: [
                risk.financial_impact !== null && risk.financial_impact !== undefined ? `INR ${risk.financial_impact} Cr` : '',
                risk.other_impact || '',
            ].filter(Boolean).join(' - '),
            trend: risk.trend || '',
            aging_days: risk.aging_days ?? null,
            owner_last_activity: risk.owner_last_acknowledged_at || risk.updated_at || null,
            score_delta_pct: risk.score_delta_pct ?? null,
            score_changed_at: risk.score_changed_at || null,
            risk,
        };
    };

    // Live updates replace the old 30s poll: refetch only when something actually
    // changed, then flash the rows that moved so the change isn't missed.
    useLiveRefresh(['risks', 'approvals', 'projects', 'snapshots'], async (events) => {
        const relevant = events.filter((event) => event.project == null || String(event.project) === String(id));
        if (events.length && !relevant.length) return;

        const before = new Map((risksRef.current || []).map((risk) => [risk.id, risk.updated_at]));
        await fetchData(true);

        const remote = relevant.filter((event) => isRemote(event, myUserId));
        if (!remote.length) return;

        const changed = (risksRef.current || [])
            .filter((risk) => before.has(risk.id) && before.get(risk.id) !== risk.updated_at)
            .map((risk) => risk.id);
        if (changed.length) {
            setFlashIds(new Set(changed));
            window.setTimeout(() => setFlashIds(new Set()), 2000);
        }
        pushToast({
            type: 'info',
            title: 'Register updated',
            message: `${remote[0].actor || 'Someone'} just made a change here.`,
        });
    });

    useEffect(() => {
        if (loading || !highlightRiskId) return;
        const row = document.getElementById(`risk-row-${highlightRiskId}`);
        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, [loading, highlightRiskId, risks]);

    // Arriving here via ?highlight= (e.g. from a dashboard risk list) opens that
    // risk's detail popup immediately, so the project page underneath is only
    // revealed once the user closes it -- rather than landing on the page first.
    const autoOpenedHighlightRef = useRef(null);
    useEffect(() => {
        if (loading || !highlightRiskId || !isDesktop) return;
        if (autoOpenedHighlightRef.current === highlightRiskId) return;
        const risk = risks.find((r) => String(r.id) === highlightRiskId);
        if (risk) {
            autoOpenedHighlightRef.current = highlightRiskId;
            setDetailRisk(toDetailRow(risk));
        }
    }, [loading, highlightRiskId, risks, isDesktop]);

    const handleAcknowledgeRisk = async (riskId) => {
        try {
            const { data } = await axios.post(`/api/risks/${riskId}/acknowledge/`);
            setDetailRisk((prev) => (prev && prev.id === riskId ? toDetailRow(data, prev.s_no - 1) : prev));
            pushToast({ type: 'success', title: 'Acknowledged', message: 'Assessment confirmed; aging reset.' });
            fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to acknowledge risk.' });
        }
    };

    const exitBulkMode = () => { setBulkMode(false); setBulkSelected(new Set()); };
    const toggleBulkSelect = (riskId) => setBulkSelected((prev) => {
        const next = new Set(prev);
        if (next.has(riskId)) next.delete(riskId); else next.add(riskId);
        return next;
    });

    // One PATCH per risk through the normal endpoint, so each row keeps its own
    // permission checks and department users still go through change requests.
    const handleBulkApply = async (changes) => {
        setBulkApplying(true);
        const payload = { ...changes };
        if (payload.owner) payload.owner_role = null;
        const ids = [...bulkSelected];
        const results = await Promise.allSettled(ids.map((riskId) => axios.patch(`/api/risks/${riskId}/`, payload)));
        const failed = results.filter((r) => r.status === 'rejected').length;
        setBulkApplying(false);
        pushToast({
            type: failed ? 'error' : 'success',
            title: failed ? 'Partly applied' : (isDeptLevel ? 'Submitted' : 'Success'),
            message: failed
                ? `${ids.length - failed} updated, ${failed} failed (no permission or invalid value).`
                : `${ids.length} ${ids.length === 1 ? 'risk' : 'risks'} ${isDeptLevel ? 'sent for admin approval.' : 'updated.'}`,
        });
        fetchData(true);
        if (failed === 0) { exitBulkMode(); return true; }
        return false;
    };

    const handleAcknowledgeJustification = async (riskId) => {
        try {
            await axios.post(`/api/risks/${riskId}/acknowledge_justification/`);
            setEditingRisk((prev) => (prev && prev.id === riskId ? { ...prev, is_justification_acknowledged: true } : prev));
            pushToast({ type: 'success', title: 'Acknowledged', message: 'Justification acknowledged.' });
            fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to acknowledge justification.' });
        }
    };

    const handleEscalateRisk = async (riskId) => {
        try {
            const [previewRes, usersRes, deptsRes] = await Promise.all([
                axios.get(`/api/risks/${riskId}/escalate_preview/`),
                axios.get('/api/users/'),
                axios.get('/api/departments/')
            ]);
            setEscalateSearch({ to: '', cc: '' });
            setEscalateDeptHeadsOnly(false);
            setEscalateModal({
                riskId,
                to: previewRes.data.to.map(u => u.id),
                cc: previewRes.data.cc.map(u => u.id),
                allUsers: usersRes.data,
                deptHeadIds: new Set(deptsRes.data.map(d => d.head).filter(Boolean)),
            });
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to load escalation recipients.' });
        }
    };

    const toggleEscalateUser = (listName, userId) => {
        setEscalateModal(prev => {
            const current = prev[listName];
            return {
                ...prev,
                [listName]: current.includes(userId) ? current.filter(id => id !== userId) : [...current, userId]
            };
        });
    };

    const sendEscalation = async () => {
        if (!escalateModal) return;
        if (escalateModal.to.length === 0) {
            pushToast({ type: 'warning', title: 'Recipient required', message: 'Select at least one "To" recipient.' });
            return;
        }
        setEscalateSending(true);
        try {
            await axios.post(`/api/risks/${escalateModal.riskId}/escalate/`, {
                recipients: escalateModal.to,
                cc_recipients: escalateModal.cc,
            });
            pushToast({ type: 'success', title: 'Escalated', message: 'Escalation email sent.' });
            setEscalateModal(null);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to escalate risk.' });
        } finally {
            setEscalateSending(false);
        }
    };

    const handleAcknowledgeAssessment = async () => {
        if (!window.confirm("Acknowledge this assessment? This will stop overdue reminders until the next assessment cycle.")) return;
        try {
            await axios.post(`/api/projects/${id}/acknowledge_assessment/`);
            pushToast({ type: 'success', title: 'Acknowledged', message: 'Assessment acknowledged.' });
            fetchData();
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to acknowledge assessment.' });
        }
    };

    // Convert empty string to null for DecimalField/DateField (DRF rejects '' for these)
    const NULLABLE_NUMERIC_FIELDS = ['financial_impact', 'mitigation_threshold', 'mitigation_target', 'mitigation_delta_measure', 'mitigation_timeline'];
    const sanitizeRiskPayload = (payload) => {
        NULLABLE_NUMERIC_FIELDS.forEach((field) => {
            if (payload[field] === '' || payload[field] === undefined) payload[field] = null;
        });
        return payload;
    };

    const handleAddRisk = async (e) => {
        e.preventDefault();
        setSaving(true);
        try {
            const addPayload = sanitizeRiskPayload({ ...riskFormData, project: id });
            await axios.post('/api/risks/', addPayload);
            pushToast({
                type: 'success',
                title: isDeptLevel ? 'Submitted' : 'Success',
                message: isDeptLevel
                    ? 'Risk entry sent for admin approval.'
                    : 'Risk entry added to every project.'
            });
            setIsAddModalOpen(false);
            fetchData(true);
        } catch (err) {
            console.error('Failed to add risk entry:', err.response?.data || err.message);
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to add risk entry.' });
        } finally {
            setSaving(false);
        }
    };

    const handleRiskSave = async (e) => {
        if (e) e.preventDefault();
        const riskId = editingRisk?.id;
        if (!riskId) return;

        if (riskFormData.mitigation_timeline !== (editingRisk.mitigation_timeline || '') && !riskFormData.mitigation_timeline_reason?.trim()) {
            pushToast({ type: 'error', title: 'Reason required', message: 'Please explain why the mitigation timeline is being re-dated.' });
            return;
        }

        setSaving(true);
        try {
            const full = sanitizeRiskPayload({ ...riskFormData });
            delete full.category_id;
            delete full.sub_risk_name;
            delete full.sub_risk;

            // Send only what actually changed. Posting the whole form back made
            // every score edit look like a full-row rewrite -- description and
            // owner rode along untouched, so the approval queue rendered them as
            // "proposed" changes and the request read like a new risk entry.
            const unchanged = (key, val) => {
                const before = editingRisk[key];
                if (before === null || before === undefined) {
                    return val === null || val === undefined || val === '';
                }
                if (val === null || val === undefined) return false;
                const a = Number(before);
                const b = Number(val);
                if (before !== '' && val !== '' && Number.isFinite(a) && Number.isFinite(b)) {
                    return a === b;
                }
                return String(before) === String(val);
            };
            const payload = Object.fromEntries(
                Object.entries(full).filter(
                    ([k, v]) => k === 'mitigation_timeline_reason' || !unchanged(k, v)
                )
            );

            if (Object.keys(payload).every(k => k === 'mitigation_timeline_reason')) {
                pushToast({ type: 'success', title: 'No changes', message: 'Nothing was changed.' });
                setEditingRisk(null);
                return;
            }

            await axios.patch(`/api/risks/${riskId}/`, payload);
            pushToast({
                type: 'success',
                title: isDeptLevel ? 'Submitted' : 'Success',
                message: isDeptLevel
                    ? 'Change sent for admin approval.'
                    : 'Risk updated successfully.'
            });
            setEditingRisk(null);
            fetchData(true);
            if (isEditRoute) {
                navigate(`/projects/${id}/risks/${riskId}`);
            }
        } catch (err) {
            console.error('Failed to update risk:', err.response?.data || err.message);
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to update risk.' });
        } finally {
            setSaving(false);
        }
    };

    const handleFileUpload = async (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const formData = new FormData();
        formData.append('file', file);
        formData.append('filename', file.name);
        formData.append('project', id);

        setUploading(true);
        try {
            await axios.post('/api/project-attachments/', formData, {
                headers: { 'Content-Type': 'multipart/form-data' }
            });
            pushToast({ type: 'success', title: 'Uploaded', message: 'File attached successfully.' });
            fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.file?.[0] || 'Failed to upload file.' });
        } finally {
            setUploading(false);
        }
    };

    const handleDeleteAttachment = async (attachId) => {
        if (!window.confirm("Delete this attachment?")) return;
        try {
            await axios.delete(`/api/project-attachments/${attachId}/`);
            pushToast({ type: 'success', title: 'Deleted', message: 'Attachment removed.' });
            fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to delete attachment.' });
        }
    };

    const openAddModal = () => {
        const userDeptId = getUserDepartmentId();
        setRiskFormData({
            category_id: '',
            sub_risk_name: '',
            description: '',
            likelihood: 1,
            impact: 1,
            weightage: '1',
            owner: userDeptId ? String(userDeptId) : '',
            owner_role: null,
            owner_position: '',
            cross_function_departments: [],
            financial_impact: '',
            other_impact: '',
            justification: '',
            existing_control: '',
            mitigation_action: '',
            mitigation_threshold: '',
            mitigation_target: '',
            mitigation_timeline: '',
            mitigation_timeline_reason: '',
            mitigation_delta_measure: '',
            mitigation_linked_to_bplan: false
        });
        setOwnerFormType('department');
        setShowDetails(true);
        setShowAssessment(true);
        setIsAddModalOpen(true);
    };

    const openEditModal = (risk) => {
        const effectiveLikelihood = risk.proposed_metrics?.likelihood ?? risk.likelihood;
        const effectiveImpact = risk.proposed_metrics?.impact ?? risk.impact;
        const effectiveWeightage = risk.proposed_metrics?.weightage ?? risk.weightage;
        const effectiveFinancialImpact = risk.proposed_metrics?.financial_impact !== undefined
            ? risk.proposed_metrics.financial_impact
            : risk.financial_impact;
        const effectiveOtherImpact = risk.proposed_metrics?.other_impact !== undefined
            ? risk.proposed_metrics.other_impact
            : risk.other_impact;
        const effectiveJustification = risk.proposed_metrics?.justification !== undefined
            ? risk.proposed_metrics.justification
            : risk.justification;
        const effectiveExistingControl = risk.proposed_metrics?.existing_control !== undefined
            ? risk.proposed_metrics.existing_control
            : risk.existing_control;
        const effectiveMitigationAction = risk.proposed_metrics?.mitigation_action !== undefined
            ? risk.proposed_metrics.mitigation_action
            : risk.mitigation_action;
        const effectiveMitigationThreshold = risk.proposed_metrics?.mitigation_threshold !== undefined
            ? risk.proposed_metrics.mitigation_threshold
            : risk.mitigation_threshold;
        const effectiveMitigationTarget = risk.proposed_metrics?.mitigation_target !== undefined
            ? risk.proposed_metrics.mitigation_target
            : risk.mitigation_target;
        const effectiveMitigationTimeline = risk.proposed_metrics?.mitigation_timeline !== undefined
            ? risk.proposed_metrics.mitigation_timeline
            : risk.mitigation_timeline;
        const effectiveMitigationDelta = risk.proposed_metrics?.mitigation_delta_measure !== undefined
            ? risk.proposed_metrics.mitigation_delta_measure
            : risk.mitigation_delta_measure;
        const effectiveLinkedToBplan = risk.proposed_metrics?.mitigation_linked_to_bplan !== undefined
            ? risk.proposed_metrics.mitigation_linked_to_bplan
            : risk.mitigation_linked_to_bplan;
        const effectiveOwnerPosition = risk.proposed_metrics?.owner_position !== undefined
            ? risk.proposed_metrics.owner_position
            : risk.owner_position;

        setEditingRisk(risk);
        setRiskFormData({
            category_id: risk.sub_risk_details?.category || '',
            sub_risk: risk.sub_risk || '',
            description: risk.description,
            likelihood: effectiveLikelihood,
            impact: effectiveImpact,
            weightage: Number(effectiveWeightage ?? 1).toString(),
            trend: risk.trend,
            justification: effectiveJustification,
            existing_control: effectiveExistingControl,
            mitigation_action: effectiveMitigationAction,
            owner: risk.owner,
            owner_role: risk.owner_role || null,
            owner_position: effectiveOwnerPosition || '',
            cross_function_departments: risk.cross_function_departments || [],
            financial_impact: effectiveFinancialImpact !== null && effectiveFinancialImpact !== undefined ? effectiveFinancialImpact : '',
            other_impact: effectiveOtherImpact || '',
            mitigation_threshold: effectiveMitigationThreshold !== null && effectiveMitigationThreshold !== undefined ? effectiveMitigationThreshold : '',
            mitigation_target: effectiveMitigationTarget !== null && effectiveMitigationTarget !== undefined ? effectiveMitigationTarget : '',
            mitigation_timeline: effectiveMitigationTimeline || '',
            mitigation_timeline_reason: '',
            mitigation_delta_measure: effectiveMitigationDelta !== null && effectiveMitigationDelta !== undefined ? effectiveMitigationDelta : '',
            mitigation_linked_to_bplan: effectiveLinkedToBplan ?? false
        });
        setOwnerFormType(risk.owner_role ? 'role' : 'department');
        setShowDetails(false);
        setShowAssessment(false);
    };

    const handleApproval = async (approvalId, action, overrides = null) => {
        if (action === 'reject') {
            setRejectionApprovalId(approvalId);
            setRejectionReason('');
            setRejectionModalOpen(true);
            return false;
        }
        setApprovalNoteApprovalId(approvalId);
        setApprovalNoteOverrides(overrides);
        setApprovalNote('');
        setApprovalNoteModalOpen(true);
        return false;
    };

    const submitRejection = async () => {
        if (!rejectionReason.trim()) {
            pushToast({ type: 'warning', title: 'Reason Required', message: 'A rejection reason is required.' });
            return;
        }
        setSaving(true);
        try {
            await axios.post(`/api/risk-change-requests/${rejectionApprovalId}/reject/`, {
                review_comment: rejectionReason
            });
            pushToast({
                type: 'error',
                title: 'Rejected',
                message: 'Approval queue updated.'
            });
            setRejectionModalOpen(false);
            setSelectedApproval(null);
            await fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to reject approval.' });
        } finally {
            setSaving(false);
        }
    };

    const submitApproval = async () => {
        setSaving(true);
        try {
            const body = {
                ...(approvalNoteOverrides ? { payload: approvalNoteOverrides } : {}),
                review_comment: approvalNote.trim()
            };
            await axios.post(`/api/risk-change-requests/${approvalNoteApprovalId}/approve/`, body);
            pushToast({
                type: 'success',
                title: 'Approved',
                message: 'Approval queue updated.'
            });
            setApprovalNoteModalOpen(false);
            setSelectedApproval(null);
            await fetchData(true);
        } catch (err) {
            console.error('Failed to approve:', err.response?.data || err.message);
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to approve request.' });
        } finally {
            setSaving(false);
        }
    };

    const submitBulkApproval = async () => {
        if (selectedApprovalIds.length === 0) return;
        setBulkApproving(true);
        try {
            const { data } = await axios.post('/api/risk-change-requests/bulk_approve/', { ids: selectedApprovalIds });
            pushToast({
                type: data.failed > 0 ? 'warning' : 'success',
                title: 'Bulk Approve',
                message: `${data.approved} approved${data.failed > 0 ? `, ${data.failed} failed` : ''}.`
            });
            setSelectedApprovalIds([]);
            await fetchData(true);
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: 'Failed to bulk approve requests.' });
        } finally {
            setBulkApproving(false);
        }
    };

    const handleStartApprovalEdit = () => {
        if (!selectedApproval) return;
        setApprovalEditPayload({
            ...(selectedApproval.risk_entry_details || {}),
            ...(selectedApproval.payload || {})
        });
        setIsEditingApproval(true);
    };

    const handleCancelApprovalEdit = () => {
        setIsEditingApproval(false);
        setApprovalEditPayload({
            ...(selectedApproval?.risk_entry_details || {}),
            ...(selectedApproval?.payload || {})
        });
    };

    const handleSaveApprovalEdit = async () => {
        if (!selectedApproval) return;
        setSaving(true);
        try {
            // Merge in the Risk Metrics section (likelihood/impact/weightage), which lives in
            // separate state (approvalForm) since it's editable even outside "Edit Proposed" mode.
            // Without this merge, saving text-field edits here silently discards any L/I/W change.
            const response = await axios.patch(`/api/risk-change-requests/${selectedApproval.id}/`, {
                payload: {
                    ...approvalEditPayload,
                    likelihood: approvalForm.likelihood,
                    impact: approvalForm.impact,
                    weightage: approvalForm.weightage
                }
            });
            pushToast({
                type: 'success',
                title: 'Changes Saved',
                message: 'Proposed change request payload has been updated.'
            });
            const updatedApproval = response.data;
            setSelectedApproval(updatedApproval);
            await fetchData(true);
            setIsEditingApproval(false);
        } catch (err) {
            pushToast({
                type: 'error',
                title: 'Error',
                message: err.response?.data?.detail || 'Failed to save changes to the change request.'
            });
        } finally {
            setSaving(false);
        }
    };

    const getDeptName = (deptId) => {
        if (!deptId) return '-';
        const dept = departments.find(d => d.id === Number(deptId) || d.id === deptId);
        return dept ? dept.name : `Dept #${deptId}`;
    };

    const getSubRiskName = (subRiskId) => {
        if (!subRiskId) return '-';
        for (const cat of categories) {
            if (cat.sub_risks) {
                const sub = cat.sub_risks.find(s => s.id === Number(subRiskId) || s.id === subRiskId);
                if (sub) return sub.name;
            }
        }
        return `Sub-risk #${subRiskId}`;
    };

    const getCategoryNameBySubRisk = (subRiskId) => {
        if (!subRiskId) return '-';
        for (const cat of categories) {
            if (cat.sub_risks) {
                const sub = cat.sub_risks.find(s => s.id === Number(subRiskId) || s.id === subRiskId);
                if (sub) return cat.name;
            }
        }
        return '-';
    };

    const getSubRiskById = (subRiskId) => {
        if (!subRiskId) return null;
        for (const cat of categories) {
            const sub = cat.sub_risks?.find((item) => String(item.id) === String(subRiskId));
            if (sub) return sub;
        }
        return null;
    };

    const buildPendingCreateRisk = (request) => {
        const payload = request.payload || {};
        const subRisk = getSubRiskById(payload.sub_risk);
        if (!subRisk) return null;

        const ownerDept = departments.find((d) => String(d.id) === String(payload.owner));
        const crossDeptIds = (payload.cross_function_departments || []).map(String);
        const crossDeptNames = crossDeptIds
            .map((deptId) => departments.find((d) => String(d.id) === deptId)?.name)
            .filter(Boolean);

        const likelihood = payload.likelihood !== undefined ? Number(payload.likelihood) : 1;
        const impact = payload.impact !== undefined ? Number(payload.impact) : 1;
        const weightage = payload.weightage !== undefined ? Number(payload.weightage) : 1;
        const riskScore = (likelihood * impact * weightage) / 5;

        return {
            id: `pending-create-${request.id}`,
            request_type: 'CREATE',
            pending_request_id: request.id,
            pending_change_count: 1,
            project: Number(payload.project) || Number(id),
            sub_risk: subRisk.id,
            sub_risk_details: {
                ...subRisk,
                category_name: categories.find((c) => String(c.id) === String(subRisk.category))?.name,
            },
            description: payload.description || '',
            likelihood,
            impact,
            weightage,
            risk_score: riskScore,
            trend: 'new',
            justification: payload.justification || '',
            existing_control: payload.existing_control || '',
            mitigation_action: payload.mitigation_action || '',
            financial_impact: payload.financial_impact !== undefined && payload.financial_impact !== '' ? Number(payload.financial_impact) : null,
            other_impact: payload.other_impact || '',
            owner: payload.owner || null,
            owner_name: ownerDept?.name || '',
            cross_function_departments: crossDeptIds,
            cross_function_department_names: crossDeptNames,
            proposed_metrics: {
                likelihood,
                impact,
                weightage,
                risk_score: riskScore,
                ...(payload.financial_impact !== undefined && payload.financial_impact !== '' ? { financial_impact: Number(payload.financial_impact) } : {}),
                ...(payload.other_impact ? { other_impact: payload.other_impact } : {}),
                ...(payload.justification ? { justification: payload.justification } : {}),
                ...(payload.existing_control ? { existing_control: payload.existing_control } : {}),
                ...(payload.mitigation_action ? { mitigation_action: payload.mitigation_action } : {})
            },
            pending_approval: true,
            created_at: request.created_at,
            updated_at: request.created_at,
        };
    };

    // The raw change-request payload only carries the fields the requester actually
    // edited (likelihood/impact/weightage) -- it never carries a precomputed score,
    // so reading `approval.payload.risk_score` was always falling back to the risk's
    // stale current score even when L/I/W were proposed. Recompute it the same way
    // the backend's _build_proposed_metrics does: (L * I * W) / 5.
    const getProposedScore = (approval) => {
        const payload = approval.payload || {};
        const current = approval.risk_entry_details || {};
        const l = payload.likelihood ?? current.likelihood;
        const i = payload.impact ?? current.impact;
        const w = payload.weightage ?? current.weightage;
        if (l == null || i == null || w == null) return null;
        return (Number(l) * Number(i) * Number(w)) / 5;
    };

    const getScoreBadge = (score) => {
        const s = Number(score);
        if (s >= 3.5) return "bg-rose-600 text-white border-rose-700 shadow-sm shadow-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800";
        if (s >= 2.8) return "bg-orange-500 text-white border-orange-600 shadow-sm shadow-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-800";
        if (s >= 2.0) return "bg-amber-400 text-slate-900 border-amber-500 shadow-sm shadow-amber-100 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800";
        return "bg-emerald-500 text-white border-emerald-600 shadow-sm shadow-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800";
    };


    const getTrendIcon = (trend) => {
        const base = "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-normal border";
        switch (trend) {
            case 'up':
                return <span className={clsx(base, "text-red-600 bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800")}><TrendingUp size={12} /> Increasing</span>;
            case 'down':
                return <span className={clsx(base, "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800")}><TrendingDown size={12} /> Decreasing</span>;
            case 'new':
                return <span className={clsx(base, "text-blue-600 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800")}>New</span>;
            case 'stable':
            default:
                return <span className={clsx(base, "text-amber-600 bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800")}><Minus size={12} /> No Change</span>;
        }
    };

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-96" /></div>;
    if (!project) return <div className="p-8 text-center text-red-500">Project not found</div>;

    // Match dashboard: only likelihood > 2 entries count toward the score
    const scoredRisks = risks.filter(r => Number(r.likelihood) > 2);
    const avgRiskScore = scoredRisks.length > 0
        ? scoredRisks.reduce((acc, r) => acc + Number(r.risk_score), 0) / scoredRisks.length
        : null;

    // Concentration = risk score / count of medium+high+critical risks -- a high
    // score spread across few risks (concentrated) reads differently from the
    // same score spread across many (diluted).
    const significantRiskCount = scoredRisks.filter(r => Number(r.risk_score) >= 2.0).length;
    const concentrationScore = avgRiskScore !== null && significantRiskCount > 0
        ? avgRiskScore / significantRiskCount
        : null;

    const riskScoreTheme = avgRiskScore === null ? 'blue'
        : avgRiskScore >= 3.5 ? 'rose'
        : avgRiskScore >= 2.0 ? 'amber'
        : 'emerald';

    const riskScoreLabel = avgRiskScore === null ? 'No risks logged yet'
        : avgRiskScore >= 3.5 ? 'Critical'
        : avgRiskScore >= 2.8 ? 'High'
        : avgRiskScore >= 2.0 ? 'Medium'
        : 'Low';

    const riskMeterTheme = {
        rose: { fill: 'bg-rose-500', pill: 'bg-rose-50 text-rose-600 dark:bg-rose-950/30 dark:text-rose-400' },
        amber: { fill: 'bg-amber-400', pill: 'bg-amber-50 text-amber-600 dark:bg-amber-950/30 dark:text-amber-400' },
        emerald: { fill: 'bg-emerald-500', pill: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-950/30 dark:text-emerald-400' },
        blue: { fill: 'bg-slate-200 dark:bg-slate-700', pill: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
    }[riskScoreTheme];

    // Same reporting-summary sentence as the portfolio dashboard, scoped to this
    // project's own scoredRisks -- highest category/department by avg score plus
    // total financial exposure. Hidden from Risk Analyst (a data-entry role with
    // no reporting need for this).
    const reportingSummary = (() => {
        const byCategory = {};
        const byDept = {};
        let totalFinancialExposure = 0;
        scoredRisks.forEach(r => {
            const catName = r.category_name || r.sub_risk_details?.category_name;
            if (catName) (byCategory[catName] = byCategory[catName] || []).push(Number(r.risk_score));
            const deptName = r.owner_name;
            if (deptName && deptName !== '-') (byDept[deptName] = byDept[deptName] || []).push(Number(r.risk_score));
            if (r.financial_impact !== null && r.financial_impact !== undefined && r.financial_impact !== '') {
                totalFinancialExposure += Number(r.financial_impact);
            }
        });
        const topOf = (map) => Object.entries(map)
            .map(([name, scores]) => ({ name, avg: scores.reduce((a, b) => a + b, 0) / scores.length }))
            .sort((a, b) => b.avg - a.avg)[0] || null;
        return {
            highestCategory: topOf(byCategory),
            highestDepartment: topOf(byDept),
            totalFinancialExposure: Math.round(totalFinancialExposure * 100) / 100,
        };
    })();
    const showReportingSummary = (user?.role_details?.name || '').trim().toLowerCase() !== 'risk analyst';

    // A risk with a pending change request or proposed metrics needs review --
    // surface it first within its category so it isn't buried in the list.
    const isPendingApproval = (risk) => (risk.pending_change_count || 0) > 0
        || Boolean(risk.proposed_metrics && Object.keys(risk.proposed_metrics).length > 0);

    // One flat row per risk, built in taxonomy-category order so the default
    // (unsorted) view still reads grouped by category the way the old table did,
    // with pending-approval risks sorted first within each category.
    // Not memoised: this block sits after the loading / not-found early returns,
    // and a hook there changes hook order between renders.
    const allMatrixRows = (() => {
        const byPendingFirst = (list) => [...list].sort((a, b) => Number(isPendingApproval(b)) - Number(isPendingApproval(a)));
        const ordered = categories.flatMap(cat => byPendingFirst(risks.filter(r => r.sub_risk_details?.category === cat.id)));
        const seen = new Set(ordered.map(r => r.id));
        const all = [...ordered, ...byPendingFirst(risks.filter(r => !seen.has(r.id)))];
        return all.map((risk, idx) => toDetailRow(risk, idx));
    })();

    // Filter options come from the rows actually on this sheet, so a facet never
    // offers a value that would filter everything away.
    const uniqueSorted = (values, compare) => [...new Set(values.filter(Boolean))].sort(compare);
    const categoryOptions = uniqueSorted(allMatrixRows.map(r => r.category)).map(v => ({ id: v, label: v }));
    const deptOptions = uniqueSorted(allMatrixRows.map(r => r.owner)).map(v => ({ id: v, label: v }));
    // ponytail: exact scores present, not buckets -- intensity already covers the
    // banded view, and buckets would duplicate it.
    const scoreOptions = uniqueSorted(
        allMatrixRows.map(r => (Number.isFinite(r.score) ? r.score.toFixed(1) : null)),
        (a, b) => Number(b) - Number(a),
    ).map(v => ({ id: v, label: v }));
    const INTENSITIES = ['Critical', 'High', 'Medium', 'Low'];
    const intensityOptions = INTENSITIES.filter(i => allMatrixRows.some(r => r.intensity === i)).map(v => ({ id: v, label: v }));

    const activeFilterCount = intensityFilter.length + scoreFilter.length + deptFilter.length + categoryFilter.length;
    const matrixRows = allMatrixRows.filter(row => matchesRiskFilters(row, {
        intensity: intensityFilter,
        score: scoreFilter,
        dept: deptFilter,
        category: categoryFilter,
    }));
    const clearFilters = () => {
        setIntensityFilter([]);
        setScoreFilter([]);
        setDeptFilter([]);
        setCategoryFilter([]);
    };

    // Cards view groups consecutive rows by category (matrixRows is already
    // ordered by taxonomy category) so each category reads as its own section.
    const matrixRowsByCategory = (() => {
        const groups = [];
        const byName = new Map();
        matrixRows.forEach((row) => {
            const key = row.category || 'Uncategorized';
            if (!byName.has(key)) {
                const group = { category: key, rows: [] };
                byName.set(key, group);
                groups.push(group);
            }
            byName.get(key).rows.push(row);
        });
        return groups;
    })();

    const AGING_STALE_DAYS = 45;
    const AGING_WARN_DAYS = 30;
    const agingTheme = (days) => days >= AGING_STALE_DAYS
        ? 'text-rose-600 bg-rose-50 border-rose-200 dark:bg-rose-950/20 dark:text-rose-400 dark:border-rose-800'
        : days >= AGING_WARN_DAYS
            ? 'text-amber-600 bg-amber-50 border-amber-200 dark:bg-amber-950/20 dark:text-amber-400 dark:border-amber-800'
            : 'text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-800';

    // Shared read-only content for a risk, reused by both the mobile detail
    // subpage and the desktop detail modal.
    const renderRiskDetailBody = (row) => {
        const risk = row.risk;
        const isProposed = risk.proposed_metrics?.risk_score != null;
        return (
            <div className="space-y-6">
                <div className="flex flex-wrap items-center gap-2">
                    {row.category && (
                        <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[10px] font-normal uppercase tracking-wide text-slate-500 dark:text-slate-400">{row.category}</span>
                    )}
                    <span className={clsx(
                        "px-2.5 py-1 rounded-full text-[11px] font-normal border",
                        isProposed ? "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800" : getScoreBadge(risk.risk_score)
                    )}>
                        Score {Number(row.score).toFixed(1)} · {isProposed ? 'Proposed' : row.intensity}
                    </span>
                    {getTrendIcon(row.trend)}
                    {row.score_delta_pct !== null && (
                        <span className={clsx(
                            "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-normal border",
                            row.score_delta_pct > 0
                                ? "text-red-600 bg-red-50 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-800"
                                : row.score_delta_pct < 0
                                    ? "text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-800"
                                    : "text-slate-500 bg-slate-50 border-slate-200 dark:bg-slate-800/40 dark:text-slate-400 dark:border-slate-700"
                        )}>
                            {row.score_delta_pct > 0 ? <TrendingUp size={12} /> : row.score_delta_pct < 0 ? <TrendingDown size={12} /> : <Minus size={12} />}
                            {row.score_delta_pct > 0 ? '+' : ''}{row.score_delta_pct}% Δ
                        </span>
                    )}
                    {row.aging_days !== null && (
                        <span className={clsx("inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-normal border", agingTheme(row.aging_days))}>
                            <Calendar size={12} /> {row.aging_days}d since owner update
                        </span>
                    )}
                    {(risk.pending_change_count > 0 || (risk.proposed_metrics && Object.keys(risk.proposed_metrics).length > 0)) && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100/80 dark:bg-amber-950/50 px-2.5 py-1 text-[9px] font-normal text-amber-800 dark:text-amber-400 border border-amber-300/40 dark:border-amber-500/20">
                            <AlertCircle size={10} className="shrink-0" /> Pending Approval
                        </span>
                    )}
                </div>

                <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">{row.description || 'No description'}</p>

                <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5 text-[12px]">
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Owner</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{row.owner || '-'}{risk.owner_position ? ` (${risk.owner_position})` : ''}</span>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Cross-department</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{row.departments || 'NA'}</span>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Likelihood / Impact / Weightage</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{row.likelihood} / {row.impact} / {row.weightage}</span>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Quantification of impact</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">{row.impact_quantification || '-'}</span>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Risk owner last update</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {row.owner_last_activity ? new Date(row.owner_last_activity).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '-'}
                            {row.aging_days !== null && <span className="text-slate-400 font-medium"> ({row.aging_days}d ago)</span>}
                        </span>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">Last score change</span>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">
                            {row.score_changed_at ? new Date(row.score_changed_at).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'No change yet'}
                            {row.score_delta_pct !== null && (
                                <span className={clsx("font-medium", row.score_delta_pct > 0 ? "text-red-500" : row.score_delta_pct < 0 ? "text-emerald-500" : "text-slate-400")}>
                                    {' '}({row.score_delta_pct > 0 ? '+' : ''}{row.score_delta_pct}%)
                                </span>
                            )}
                        </span>
                    </div>
                </div>

                <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Justification</span>
                        <p className="text-[12px] italic text-slate-500 dark:text-slate-400">{row.justification || '-'}</p>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Existing control</span>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400">{row.existing_control || '-'}</p>
                    </div>
                    <div>
                        <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Mitigation action</span>
                        <p className="text-[12px] text-slate-500 dark:text-slate-400">{row.mitigation_action || '-'}</p>
                    </div>
                    {row.mitigation_metrics && (
                        <div>
                            <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Mitigation metrics</span>
                            <p className="text-[12px] text-slate-500 dark:text-slate-400">{row.mitigation_metrics}</p>
                            {risk.mitigation_linked_to_bplan && (
                                <span className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 text-[9px] font-black text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                    Linked to B-Plan
                                </span>
                            )}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    return (
        <>
            {!routeRiskId && (
            <div className="space-y-4 animate-slide-in">
                <PageTitleBar
                    title={project.name}
                    subtitle={`Project Risk Matrix • ${project.code} • ${project.stage}`}
                    rightNode={
                        canEditRisks && (
                            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                                <button 
                                    onClick={openAddModal}
                                    className="btn-primary flex items-center gap-2"
                                >
                                    <Plus size={18} /> {isDeptLevel ? 'Request Risk' : 'Add Risk Entry'}
                                </button>
                            </div>
                        )
                    }
                />

                {canViewApprovals() && pendingApprovals.length > 0 && (
                    <SectionCard
                        title="Pending Risk Approvals"
                        className="border border-amber-200 bg-amber-50/40 shadow-sm rounded-md"
                        rightNode={canEditApprovals() && selectedApprovalIds.length > 0 && (
                            <button
                                type="button"
                                onClick={submitBulkApproval}
                                disabled={bulkApproving}
                                className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-2 text-[12px] font-bold text-white hover:bg-blue-700 transition shadow-sm disabled:opacity-60"
                            >
                                <Check size={14} /> {bulkApproving ? 'Approving...' : `Approve Selected (${selectedApprovalIds.length})`}
                            </button>
                        )}
                    >
                        <div className="grid grid-cols-1 gap-3">
                            {pendingApprovals.map((approval) => (
                                <div
                                    key={approval.id}
                                    onClick={() => setSelectedApproval(approval)}
                                    className="rounded-md border border-amber-200 bg-white p-3 shadow-sm dark:bg-slate-900 dark:border-amber-500/20 hover:bg-amber-50/50 dark:hover:bg-slate-800/50 cursor-pointer transition-all hover:border-amber-300 dark:hover:border-amber-500/40"
                                >
                                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-nowrap whitespace-nowrap overflow-hidden">
                                                {canEditApprovals() && (
                                                    <input
                                                        type="checkbox"
                                                        className="m-0 shrink-0 h-4 w-4 rounded border-amber-300"
                                                        checked={selectedApprovalIds.includes(approval.id)}
                                                        onClick={(e) => e.stopPropagation()}
                                                        onChange={(e) => {
                                                            setSelectedApprovalIds((prev) =>
                                                                e.target.checked ? [...prev, approval.id] : prev.filter((id) => id !== approval.id)
                                                            );
                                                        }}
                                                    />
                                                )}
                                                <ShieldCheck size={16} className="text-amber-600 shrink-0" />
                                                <span className="text-[13px] leading-none font-black text-slate-900 dark:text-white truncate">
                                                    {approval.request_type === 'CREATE' ? 'New departmental risk' : 'Department risk change'}
                                                </span>
                                                <span className="inline-flex items-center rounded bg-amber-100 px-1.5 py-1 text-[10px] leading-none font-black text-amber-700 shrink-0">
                                                    {approval.requested_by_name}
                                                </span>
                                                {approval.project_details?.psp_flow && (
                                                    <span className="inline-flex items-center rounded bg-violet-100 px-1.5 py-1 text-[10px] leading-none font-black text-violet-700 shrink-0">
                                                        Awaiting {approval.current_stage_label}
                                                    </span>
                                                )}
                                                <span className="inline-flex items-center text-[9px] leading-none font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/30 px-1.5 py-1 rounded shrink-0">
                                                    Click to view details
                                                </span>
                                            </div>
                                            <p className="mt-1 text-[12px] text-slate-500">
                                                {approval.risk_entry_details?.sub_risk_details?.name || approval.payload?.sub_risk_name || 'New risk'} • {new Date(approval.created_at).toLocaleString()}
                                            </p>
                                            <div className="mt-2 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-1.5 text-[11px]">
                                                <div>
                                                    <span className="text-slate-400 font-bold block">Category</span>
                                                    <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                                        {approval.risk_entry_details?.category_name
                                                            || getCategoryNameBySubRisk(approval.payload?.sub_risk || approval.payload?.sub_risk_id)}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-slate-400 font-bold block">Owner</span>
                                                    <p className="font-semibold text-slate-700 dark:text-slate-300 truncate">
                                                        {approval.risk_entry_details?.owner_name || approval.payload?.owner_name || '-'}
                                                    </p>
                                                    {(approval.risk_entry_details?.owner_position || approval.payload?.owner_position) && (
                                                        <p className="text-[10px] text-slate-400 font-semibold truncate">
                                                            {approval.risk_entry_details?.owner_position || approval.payload?.owner_position}
                                                        </p>
                                                    )}
                                                </div>
                                                <div>
                                                    <span className="text-slate-400 font-bold block">L / I / W</span>
                                                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                                                        {['likelihood', 'impact', 'weightage'].map((field, idx) => {
                                                            const oldVal = approval.risk_entry_details?.[field];
                                                            const hasProposed = approval.payload && field in approval.payload;
                                                            const newVal = hasProposed ? approval.payload[field] : oldVal;
                                                            const changed = approval.request_type === 'UPDATE' && hasProposed && oldVal != null && Number(oldVal) !== Number(newVal);
                                                            return (
                                                                <span key={field}>
                                                                    {idx > 0 && ' / '}
                                                                    {changed ? (
                                                                        <><span className="text-slate-400 line-through">{oldVal}</span> {'→'} {newVal}</>
                                                                    ) : (newVal ?? '-')}
                                                                </span>
                                                            );
                                                        })}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-slate-400 font-bold block">Score</span>
                                                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                                                        {(() => {
                                                            const proposedScore = getProposedScore(approval);
                                                            const oldScore = approval.risk_entry_details?.risk_score;
                                                            const newDisplay = proposedScore !== null ? proposedScore.toFixed(1) : (oldScore ?? '-');
                                                            const changed = approval.request_type === 'UPDATE' && oldScore != null && proposedScore !== null && Number(oldScore).toFixed(1) !== newDisplay;
                                                            return changed ? (
                                                                <><span className="text-slate-400 line-through">{Number(oldScore).toFixed(1)}</span> {'→'} {newDisplay}</>
                                                            ) : newDisplay;
                                                        })()}
                                                    </p>
                                                </div>
                                            </div>
                                            {(approval.payload?.justification || approval.risk_entry_details?.justification) && (
                                                <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2">
                                                    <span className="font-bold text-slate-400">Justification: </span>
                                                    {approval.payload?.justification || approval.risk_entry_details?.justification}
                                                </p>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0" onClick={(e) => e.stopPropagation()}>
                                            {canEditApprovals() && (
                                                <>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApproval(approval.id, 'approve')}
                                                        className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-3 py-2 text-[12px] font-bold text-white hover:bg-blue-700 transition shadow-sm"
                                                    >
                                                        <Check size={14} /> Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApproval(approval.id, 'reject')}
                                                        className="inline-flex items-center gap-1 rounded-md bg-white dark:bg-slate-900 px-3 py-2 text-[12px] font-bold text-slate-600 dark:text-slate-300 border border-enterprise-line hover:bg-slate-50 dark:hover:bg-slate-800 transition shadow-sm"
                                                    >
                                                        <X size={14} /> Reject
                                                    </button>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </SectionCard>
                )}

                {showReportingSummary && (reportingSummary.highestCategory || reportingSummary.highestDepartment || (canView('financial_exposure') && reportingSummary.totalFinancialExposure > 0)) && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-sm text-slate-600 dark:text-slate-400">
                        {reportingSummary.highestCategory && (
                            <>Highest risk category: <strong className="text-slate-900 dark:text-slate-100">{reportingSummary.highestCategory.name}</strong> ({reportingSummary.highestCategory.avg.toFixed(1)}). </>
                        )}
                        {reportingSummary.highestDepartment && (
                            <>Highest risk department: <strong className="text-slate-900 dark:text-slate-100">{reportingSummary.highestDepartment.name}</strong> ({reportingSummary.highestDepartment.avg.toFixed(1)}). </>
                        )}
                        {canView('financial_exposure') && (
                            <>Total financial exposure: <strong className="text-slate-900 dark:text-slate-100">₹{reportingSummary.totalFinancialExposure.toLocaleString()} Cr</strong>.</>
                        )}
                    </div>
                )}

                {/* Project Stats Banner */}
                {(riskAccess === 'all' || riskAccess === 'all_view') && (
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        <KpiCard
                            label="Current Stage"
                            value={project.stage || 'Pipeline'}
                            sub={[project.taken_type || project.technology, project.capacity_mw ? `${project.capacity_mw} MW` : null].filter(Boolean).join(' • ')}
                            icon={TrendingUp}
                            theme="blue"
                        />
                        <KpiCard
                            label="Risk Score"
                            value={
                                <>
                                    {avgRiskScore !== null ? avgRiskScore.toFixed(1) : '—'}
                                    <span className="text-[14px] font-semibold text-slate-400 dark:text-slate-500 ml-1">/ 5.0</span>
                                </>
                            }
                            icon={AlertTriangle}
                            theme={riskScoreTheme}
                            footer={
                                <div className="mt-2">
                                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                        <div
                                            className={clsx("h-full rounded-full transition-all duration-500", riskMeterTheme.fill)}
                                            style={{ width: `${avgRiskScore !== null ? Math.min(100, (avgRiskScore / 5) * 100) : 0}%` }}
                                        />
                                    </div>
                                    <span className={clsx("mt-2 inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wide", riskMeterTheme.pill)}>
                                        {riskScoreLabel}
                                    </span>
                                </div>
                            }
                        />
                        <KpiCard
                            label="Risk Concentration"
                            value={concentrationScore !== null ? concentrationScore.toFixed(2) : '—'}
                            sub={significantRiskCount > 0 ? `Across ${significantRiskCount} medium+ risk${significantRiskCount === 1 ? '' : 's'}` : 'No medium+ risks'}
                            icon={Filter}
                            theme="indigo"
                        />
                        <KpiCard
                            label="Assessment Date"
                            value={project.assessment_date ? new Date(project.assessment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Pending'}
                            sub={
                                project.is_overdue
                                    ? 'Overdue -- action needed'
                                    : project.is_assessment_acknowledged
                                        ? `Acknowledged${project.assessment_acknowledged_by_name ? ' by ' + project.assessment_acknowledged_by_name : ''}`
                                        : '5 business days prior'
                            }
                            icon={AlertCircle}
                            theme={project.is_overdue ? 'rose' : 'indigo'}
                            editable={canSystemApprove()}
                            inputType="date"
                            rawValue={project.assessment_date}
                            onSave={async (val) => {
                                await axios.patch(`/api/projects/${id}/`, { assessment_date: val || null });
                                pushToast({ type: 'success', title: 'Updated', message: 'Assessment date saved.' });
                                fetchData();
                            }}
                            footer={project.is_overdue && canEditApprovals() && (
                                <button
                                    type="button"
                                    onClick={handleAcknowledgeAssessment}
                                    className="mt-2 inline-flex items-center gap-1 rounded-md bg-indigo-50 dark:bg-indigo-500/10 px-2.5 py-1.5 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-100 dark:hover:bg-indigo-500/20 transition"
                                >
                                    <Check size={12} /> Acknowledge
                                </button>
                            )}
                        />
                        <KpiCard 
                            label="Next Review" 
                            value={project.next_review_date ? new Date(project.next_review_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'TBD'} 
                            sub="Upcoming oversight"
                            icon={ChevronRight}
                            theme="emerald"
                            editable={canSystemApprove()}
                            inputType="date"
                            rawValue={project.next_review_date}
                            onSave={async (val) => {
                                await axios.patch(`/api/projects/${id}/`, { next_review_date: val || null });
                                pushToast({ type: 'success', title: 'Updated', message: 'Next review date saved.' });
                                fetchData();
                            }}
                        />
                    </div>
                )}

                {project.department_scores && project.department_scores.length > 0 && (
                    <SectionCard
                        title="Department Scores"
                        subtitle="Average risk score per owning department, for performance tracking"
                        className="border border-enterprise-line shadow-sm rounded-md"
                    >
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
                            {project.department_scores.map((dept) => (
                                <div
                                    key={dept.department_id}
                                    className="flex items-center justify-between gap-3 rounded-lg border border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-900 px-3.5 py-3"
                                >
                                    <div className="min-w-0">
                                        <p className="text-[12px] font-bold text-slate-800 dark:text-slate-200 truncate">{dept.department_name}</p>
                                        <p className="text-[10px] font-semibold text-slate-400">{dept.risk_count} {dept.risk_count === 1 ? 'risk' : 'risks'}</p>
                                    </div>
                                    <span className={clsx("shrink-0 px-2.5 py-1 rounded-full text-[12px] font-black border", getScoreBadge(dept.avg_score))}>
                                        {dept.avg_score.toFixed(1)}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </SectionCard>
                )}

                <SectionCard
                    noPadding={true}
                    title={
                        <span className="flex items-center gap-2.5">
                            <span className="text-base font-bold text-slate-900 dark:text-white">Risk Matrix Data</span>
                            <span className="inline-flex items-center justify-center px-2.5 py-0.5 rounded-full text-xs font-extrabold bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/60 shadow-xs leading-none">
                                {matrixRows.length}{activeFilterCount > 0 && ` of ${allMatrixRows.length}`} {matrixRows.length === 1 ? 'risk' : 'risks'}
                            </span>
                        </span>
                    }
                    rightNode={
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <div className="flex items-center gap-1.5 shrink-0">
                                <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
                            </div>
                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md shrink-0">
                                <button
                                    onClick={() => setRiskView('cards')}
                                    className={clsx("p-1 rounded-sm transition-all text-[10px] font-bold px-2", riskView === 'cards' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                >
                                    Cards
                                </button>
                                <button 
                                    onClick={() => setRiskView('viz')}
                                    className={clsx("p-1 rounded-sm transition-all text-[10px] font-bold px-2", riskView === 'viz' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                >
                                    Heatmap
                                </button>
                            </div>
                        </div>
                    }
                    className="border border-enterprise-line shadow-sm rounded-md !overflow-visible relative"
                >

                    <div className="flex flex-wrap items-center gap-2 sm:gap-3 border-b border-enterprise-line px-4 py-3">
                        <div className="w-44">
                            <MultiSelect options={intensityOptions} selected={intensityFilter} onChange={setIntensityFilter} placeholder="All Severities" />
                        </div>
                        <div className="w-40">
                            <MultiSelect options={scoreOptions} selected={scoreFilter} onChange={setScoreFilter} placeholder="All Scores" columns={2} />
                        </div>
                        <div className="w-52">
                            <MultiSelect options={deptOptions} selected={deptFilter} onChange={setDeptFilter} placeholder="All Departments" />
                        </div>
                        <div className="w-52">
                            <MultiSelect options={categoryOptions} selected={categoryFilter} onChange={setCategoryFilter} placeholder="All Categories" />
                        </div>
                        {canEditRisks && riskView === 'cards' && (
                            <div className="ml-auto flex items-center gap-2">
                                {bulkMode && (
                                    <>
                                        <span className="text-[12px] font-bold text-slate-500 dark:text-slate-400">{bulkSelected.size} selected</span>
                                        <button
                                            type="button"
                                            onClick={() => setBulkSelected(new Set(matrixRows.filter((r) => canEditRow(r.risk)).map((r) => r.id)))}
                                            className="text-[12px] font-bold text-blue-600 hover:underline"
                                        >
                                            Select all
                                        </button>
                                        <button
                                            type="button"
                                            disabled={bulkSelected.size === 0}
                                            onClick={() => setIsBulkEditOpen(true)}
                                            className="btn-primary !h-8 !px-3 text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                                        >
                                            <Edit2 size={14} /> Edit selected
                                        </button>
                                    </>
                                )}
                                <button type="button" onClick={() => (bulkMode ? exitBulkMode() : setBulkMode(true))} className="btn-secondary !h-8 !px-3 text-xs">
                                    {bulkMode ? 'Cancel' : 'Bulk Edit'}
                                </button>
                            </div>
                        )}
                        {activeFilterCount > 0 && (
                            <button
                                type="button"
                                onClick={clearFilters}
                                className="inline-flex items-center gap-1 text-[12px] font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition"
                            >
                                <X size={14} /> Clear ({activeFilterCount})
                            </button>
                        )}
                    </div>

                    {riskView === 'viz' ? (
                        <RiskHeatmap risks={matrixRows.map((row) => row.risk)} />
                    ) : (
                        <div className="overflow-x-auto">
                            {matrixRows.length === 0 ? (
                                <div className="flex flex-col items-center justify-center py-16 text-slate-400">
                                    <AlertCircle size={28} className="mb-2 opacity-30" />
                                    <p className="text-sm font-bold">No risks match this view</p>
                                    <p className="text-xs mt-1">Add a risk entry to get started.</p>
                                </div>
                            ) : (
                                <div className="p-4 space-y-6">
                                {matrixRowsByCategory.map((group) => (
                                    <div key={group.category}>
                                        <div className="mb-3 flex items-center gap-2.5">
                                            <span className="h-2.5 w-2.5 rounded-full bg-blue-500 dark:bg-blue-400 shrink-0" />
                                            <h3 className="text-[12px] font-black uppercase tracking-wide text-slate-600 dark:text-slate-300">{group.category}</h3>
                                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                                                {group.rows.length}
                                            </span>
                                            <span className="h-px flex-1 bg-slate-100 dark:bg-slate-800" />
                                        </div>
                                        <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
                                    {group.rows.map((row) => {
                                        const risk = row.risk;
                                        const isProposed = risk.proposed_metrics?.risk_score != null;
                                        const hasPending = (risk.pending_change_count || 0) > 0 || (risk.proposed_metrics && Object.keys(risk.proposed_metrics).length > 0);
                                        return (
                                            <div
                                                key={row.id}
                                                id={`risk-row-${row.id}`}
                                                onClick={() => (bulkMode ? (canEditRow(risk) && toggleBulkSelect(row.id)) : openRisk(row))}
                                                className={clsx(
                                                    bulkMode && bulkSelected.has(row.id) && 'ring-2 ring-blue-500',
                                                    bulkMode && !canEditRow(risk) && 'opacity-50 cursor-not-allowed',
                                                    "group cursor-pointer rounded-xl border bg-white dark:bg-slate-900 p-4 shadow-sm transition-all duration-200 hover:shadow-lg hover:-translate-y-0.5 flex flex-col gap-3",
                                                    flashIds.has(row.id) && 'animate-row-flash',
                                                    String(row.id) === highlightRiskId
                                                        ? 'ring-2 ring-blue-500 border-blue-300 bg-blue-50/60 dark:bg-blue-500/10'
                                                        : hasPending
                                                            ? 'border-amber-300/70 dark:border-amber-500/30 bg-amber-50/50 dark:bg-amber-950/10'
                                                            : 'border-enterprise-line dark:border-slate-800'
                                                )}
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <span className="text-[10px] font-black uppercase tracking-wide text-slate-400 truncate">{row.category || '—'}</span>
                                                    <span className={clsx(
                                                        "shrink-0 px-2 py-0.5 rounded-full text-[10px] font-black border",
                                                        isProposed ? "bg-amber-100 text-amber-700 border-amber-300 dark:bg-amber-950/30 dark:text-amber-400 dark:border-amber-800" : getScoreBadge(risk.risk_score)
                                                    )}>
                                                        {Number(row.score).toFixed(1)}
                                                    </span>
                                                </div>
                                                <div>
                                                    <h4 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">{row.sub_risk || 'Risk Entry'}</h4>
                                                    <p className="mt-1 text-[12px] text-slate-500 dark:text-slate-400 line-clamp-2">{row.description || 'No description'}</p>
                                                </div>
                                                {hasPending && (
                                                    <span className="inline-flex items-center gap-1 self-start rounded bg-amber-100/80 dark:bg-amber-950/50 px-2 py-0.5 text-[9px] font-black text-amber-800 dark:text-amber-400 border border-amber-300/40 dark:border-amber-500/20">
                                                        <AlertCircle size={10} className="shrink-0" /> Pending Approval
                                                    </span>
                                                )}
                                                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                                    <span className="truncate">{row.owner || 'Unassigned'}</span>
                                                    <span className="shrink-0">L{row.likelihood} · I{row.impact} · W{row.weightage}</span>
                                                </div>
                                                <div>
                                                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                                        <div
                                                            className={clsx("h-full rounded-full", isProposed ? "bg-amber-400 dark:bg-amber-500" : getScoreBadge(risk.risk_score).split(' ')[0])}
                                                            style={{ width: `${Math.min(100, (row.score / 5) * 100)}%` }}
                                                        />
                                                    </div>
                                                    <div className="mt-1 flex items-center justify-between">
                                                        <span className={clsx("inline-block text-[10px] font-black", isProposed ? "text-amber-600 dark:text-amber-400" : "text-slate-500 dark:text-slate-400")}>
                                                            {isProposed ? 'Proposed' : row.intensity}
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            {row.score_delta_pct !== null && (
                                                                <span className={clsx(
                                                                    "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-black",
                                                                    row.score_delta_pct > 0
                                                                        ? "text-red-600 bg-red-50 border-red-200 dark:bg-red-950/20 dark:text-red-400 dark:border-red-800"
                                                                        : row.score_delta_pct < 0
                                                                            ? "text-emerald-600 bg-emerald-50 border-emerald-200 dark:bg-emerald-950/20 dark:text-emerald-400 dark:border-emerald-800"
                                                                            : "text-slate-500 bg-slate-50 border-slate-200 dark:bg-slate-800/40 dark:text-slate-400 dark:border-slate-700"
                                                                )}>
                                                                    {row.score_delta_pct > 0 ? <TrendingUp size={9} /> : row.score_delta_pct < 0 ? <TrendingDown size={9} /> : <Minus size={9} />}
                                                                    {row.score_delta_pct > 0 ? '+' : ''}{row.score_delta_pct}%
                                                                </span>
                                                            )}
                                                            {row.aging_days !== null && (
                                                                <span className={clsx("inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[9px] font-black", agingTheme(row.aging_days))}>
                                                                    <Calendar size={9} /> Aging {row.aging_days}d
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })}
                                        </div>
                                    </div>
                                ))}
                                </div>
                            )}
                            <div className="sticky left-0 mt-6 min-w-full max-w-full pb-4">
                                <SectionCard 
                                    title="Project Attachments"
                                    subtitle="Supporting documents and evidence"
                                    rightNode={
                                        <label className="btn-primary flex items-center justify-center gap-1.5 cursor-pointer text-xs !h-8 !px-3.5 !rounded-lg active:scale-95 transition-all duration-200">
                                            {uploading ? (
                                                <div className="h-3 w-3 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            ) : (
                                                <Plus size={14} />
                                            )}
                                            <span>{uploading ? 'Uploading...' : 'Attach File'}</span>
                                            <input
                                                type="file"
                                                className="hidden"
                                                accept=".pdf,.jpg,.jpeg,.png,.gif,.webp,.bmp,.doc,.docx,.xls,.xlsx,.csv,.ppt,.pptx"
                                                onChange={handleFileUpload}
                                                disabled={uploading}
                                            />
                                        </label>
                                    }
                                    className="border border-enterprise-line shadow-sm rounded-md"
                                >
                                    {project.attachments?.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-8 text-slate-400">
                                            <Paperclip size={24} className="mb-2 opacity-20" />
                                            <p className="text-[11px] font-bold">No attachments yet</p>
                                        </div>
                                    ) : (
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                            {project.attachments?.map(file => (
                                                <div key={file.id} className="group flex items-center gap-3 p-2 rounded-lg border border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/30 hover:bg-white dark:hover:bg-slate-800 hover:border-blue-200 dark:hover:border-blue-500/30 hover:shadow-sm transition-all">
                                                    <div className="h-8 w-8 rounded-md bg-blue-100 dark:bg-blue-500/10 flex items-center justify-center text-blue-600 dark:text-blue-400 shrink-0">
                                                        <FileText size={16} />
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className="text-[12px] font-black text-slate-900 dark:text-white truncate" title={file.filename}>
                                                            {file.filename}
                                                        </p>
                                                        <p className="text-[10px] font-bold text-slate-400">
                                                            {new Date(file.uploaded_at).toLocaleDateString()} • {file.uploaded_by_name}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <button 
                                                            onClick={() => setViewerUrl(file.file)}
                                                            className="p-1.5 text-slate-400 hover:text-blue-600 transition"
                                                            title="View File"
                                                        >
                                                            <ExternalLink size={14} />
                                                        </button>
                                                        <button 
                                                            onClick={() => handleDeleteAttachment(file.id)}
                                                            className="p-1.5 text-slate-400 hover:text-red-600 transition"
                                                            title="Delete"
                                                        >
                                                            <Trash2 size={14} />
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </SectionCard>
                            </div>
                        </div>
                    )}
                </SectionCard>
            </div>
            )}

            {routeRiskId && !isEditRoute && (() => {
                const row = allMatrixRows.find((r) => String(r.id) === routeRiskId);
                if (!row) {
                    return (
                        <div className="space-y-4 animate-slide-in pb-4">
                            <DetailPageHeader title="Risk not found" backTo={`/projects/${id}/risks`} />
                            <p className="text-sm text-slate-400 px-1">This risk couldn't be found. It may have been removed.</p>
                        </div>
                    );
                }
                const risk = row.risk;
                return (
                    <div className="flex flex-col gap-4 min-h-full animate-fade-in">
                        {/* fade-in, not slide-in: slideIn leaves a persistent transform
                            (animation-fill-mode: forwards), which makes the wrapper a containing
                            block for positioned descendants. The action bar below is sticky (not
                            fixed) so it survives the root `zoom` too: mt-auto parks it at the
                            bottom when content is short, sticky keeps it in view when it isn't. */}
                        <DetailPageHeader title={row.sub_risk || 'Risk Entry'} backTo={`/projects/${id}/risks`} />
                        <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md">
                            {renderRiskDetailBody(row)}
                        </SectionCard>
                        <div className="mt-auto sticky bottom-0 z-20 -mx-4 lg:-mx-8 px-4 lg:px-8 flex flex-wrap items-center justify-end gap-2.5 border-t border-enterprise-line dark:border-slate-800 bg-white dark:bg-slate-900 py-3 shadow-[0_-4px_12px_rgba(0,0,0,0.06)]">
                            {canEditApprovals() && (
                                <button
                                    type="button"
                                    onClick={() => { navigate(`/projects/${id}/risks`); handleEscalateRisk(risk.id); }}
                                    className="h-10 px-5 inline-flex items-center justify-center gap-2 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 font-semibold text-sm hover:bg-amber-100 dark:hover:bg-amber-950/40 transition-all duration-200 active:scale-95"
                                >
                                    <AlertTriangle size={16} /> Escalate
                                </button>
                            )}
                            {canAcknowledge(risk) && (
                                <button
                                    type="button"
                                    onClick={() => handleAcknowledgeRisk(risk.id)}
                                    title="Confirm the current assessment still holds -- resets aging without editing"
                                    className="btn-secondary"
                                >
                                    <Check size={16} /> Acknowledge
                                </button>
                            )}
                            {canEditRow(risk) && (
                                <button
                                    type="button"
                                    onClick={() => navigate(`/projects/${id}/risks/${risk.id}/edit`)}
                                    className="btn-primary"
                                >
                                    <Edit2 size={16} /> Edit
                                </button>
                            )}
                            <button type="button" onClick={() => navigate(`/projects/${id}/risks`)} className="btn-secondary">
                                Close
                            </button>
                        </div>
                    </div>
                );
            })()}

            <BulkEditModal
                isOpen={isBulkEditOpen}
                onClose={() => setIsBulkEditOpen(false)}
                count={bulkSelected.size}
                applying={bulkApplying}
                onApply={handleBulkApply}
                fields={[
                    { key: 'owner', label: 'Owner (Department)', type: 'select', options: departments.map((d) => ({ value: d.id, label: d.name })) },
                    { key: 'likelihood', label: 'Likelihood', type: 'select', options: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) })) },
                    { key: 'impact', label: 'Impact', type: 'select', options: [1, 2, 3, 4, 5].map((n) => ({ value: n, label: String(n) })) },
                ]}
            />

            {/* Desktop only: view opens as a modal over the matrix instead of the mobile subpage. */}
            {isDesktop && detailRisk && (
                <Modal
                    isOpen={true}
                    onClose={() => setDetailRisk(null)}
                    title={detailRisk.sub_risk || 'Risk Entry'}
                    hideCloseButton
                    footer={
                        <>
                            {canEditApprovals() && (
                                <button
                                    type="button"
                                    onClick={() => { const riskId = detailRisk.risk.id; setDetailRisk(null); handleEscalateRisk(riskId); }}
                                    className="h-10 px-5 inline-flex items-center justify-center gap-2 rounded-lg border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-950/20 text-amber-700 dark:text-amber-400 font-semibold text-sm hover:bg-amber-100 dark:hover:bg-amber-950/40 transition-all duration-200 active:scale-95"
                                >
                                    <AlertTriangle size={16} /> Escalate
                                </button>
                            )}
                            {canAcknowledge(detailRisk.risk) && (
                                <button
                                    type="button"
                                    onClick={() => handleAcknowledgeRisk(detailRisk.risk.id)}
                                    title="Confirm the current assessment still holds -- resets aging without editing"
                                    className="btn-secondary"
                                >
                                    <Check size={16} /> Acknowledge
                                </button>
                            )}
                            {canEditRow(detailRisk.risk) && (
                                <button
                                    type="button"
                                    onClick={() => openEditForRisk(detailRisk.risk)}
                                    className="btn-primary"
                                >
                                    <Edit2 size={16} /> Edit
                                </button>
                            )}
                            <button type="button" onClick={() => setDetailRisk(null)} className="btn-secondary">
                                Close
                            </button>
                        </>
                    }
                >
                    {renderRiskDetailBody(detailRisk)}
                </Modal>
            )}

            {/* Edit route lands here for one render before the sync effect populates
                editingRisk from `risks` -- show a skeleton, or a not-found message
                if the id genuinely doesn't match any risk. */}
            {routeRiskId && isEditRoute && (!editingRisk || String(editingRisk.id) !== routeRiskId) && (
                <div className="space-y-4 animate-slide-in pb-4">
                    <DetailPageHeader title="Update Risk Entry" backTo={`/projects/${id}/risks/${routeRiskId}`} />
                    {risks.find((r) => String(r.id) === routeRiskId) ? (
                        <Skeleton className="h-96 rounded-2xl" />
                    ) : (
                        <p className="text-sm text-slate-400 px-1">This risk couldn't be found. It may have been removed.</p>
                    )}
                </div>
            )}

            {/* Modals moved outside to prevent transform conflicts */}
            {((editingRisk && (!isEditRoute || String(editingRisk.id) === routeRiskId)) || isAddModalOpen) && (() => {
                const isRowEditable = editingRisk ? canEditRow(editingRisk) : canEditRisks;
                const canEditField = (fieldName) => isRowEditable && canEditColumn(fieldName);
                const canEditOwnerField = canEditRiskDetails && isRowEditable && canEditColumn('owner');
                const canEditWeightageField = canEditRiskDetails && isRowEditable && canEditColumn('weightage');

                const formEl = (
                            <form onSubmit={editingRisk ? handleRiskSave : handleAddRisk} className="flex flex-col flex-1 overflow-hidden">
                                <div className="px-8 py-6 overflow-y-auto space-y-6 flex-1">
                                    {/* Read-only notification banner when user cannot edit this risk */}
                                    {editingRisk && !isRowEditable && (
                                        <div className="flex items-center gap-3 p-3 bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg">
                                            <AlertCircle size={16} className="text-slate-500 shrink-0" />
                                            <p className="text-[12px] font-bold text-slate-600 dark:text-slate-300">Read-only access — you do not have permission to edit this risk entry.</p>
                                        </div>
                                    )}

                                    {/* Department-level users editing: show restricted banner */}
                                    {isDeptLevel && editingRisk && isRowEditable && (
                                        <div className="flex items-center gap-3 p-3 bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/20 rounded-lg">
                                            <AlertCircle size={16} className="text-amber-600 shrink-0" />
                                            <p className="text-[12px] font-bold text-amber-700 dark:text-amber-400">Department-level access — modifications to score or comment fields will be sent as a change request for admin approval.</p>
                                        </div>
                                    )}

                                    <div className="space-y-4">
                                        <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                            <button
                                                type="button"
                                                onClick={() => setShowDetails(!showDetails)}
                                                className="w-full flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                            >
                                                <div className="flex items-center gap-2 text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                                    <span>Risk Taxonomy & Description</span>
                                                    {!showDetails && (
                                                        <span className="text-[10px] text-slate-400 font-medium normal-case">(Category, Sub-Risk, Description)</span>
                                                    )}
                                                </div>
                                                {showDetails ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                                            </button>
                                            
                                            {showDetails && (
                                                <div className="p-4 space-y-4 bg-white dark:bg-slate-900 animate-fade-in border-t border-slate-100 dark:border-slate-800">
                                                    {editingRisk ? (
                                                        <div className="space-y-4">
                                                            <div className="grid grid-cols-2 gap-6">
                                                                <div>
                                                                    <label className="field-label">Risk Category</label>
                                                                    <p className="field-input bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center">
                                                                        {categories.find(cat => String(cat.id) === String(riskFormData.category_id))?.name || '-'}
                                                                    </p>
                                                                </div>
                                                                <div>
                                                                    <label className="field-label">Sub-Risk</label>
                                                                    <p className="field-input bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 flex items-center">
                                                                        {editSubRisks.find(subRisk => String(subRisk.id) === String(riskFormData.sub_risk))?.name || '-'}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                            <div>
                                                                <label className="field-label">Risk Description</label>
                                                                <p className="field-input bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 whitespace-pre-wrap">
                                                                    {riskFormData.description || '-'}
                                                                </p>
                                                            </div>
                                                            <p className="text-[12px] font-bold text-slate-500 dark:text-slate-400">
                                                                Category, sub-risk, and description can only be changed from Master Data.
                                                            </p>
                                                        </div>
                                                    ) : (
                                                        <div className="space-y-4">
                                                            <div className="grid grid-cols-2 gap-6">
                                                                <div>
                                                                    <label className="field-label">Category<span className="text-rose-500 ml-0.5">*</span></label>
                                                                    <select
                                                                        className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                        required
                                                                        value={riskFormData.category_id}
                                                                        onChange={e => setRiskFormData({...riskFormData, category_id: e.target.value})}
                                                                        disabled={!canEditField('category')}
                                                                    >
                                                                        <option value="">-- Choose Category --</option>
                                                                        {categories.map(cat => (
                                                                            <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                                        ))}
                                                                    </select>
                                                                </div>
                                                                <div>
                                                                    <label className="field-label">Sub-Risk<span className="text-rose-500 ml-0.5">*</span></label>
                                                                    <input
                                                                        type="text"
                                                                        className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                        required
                                                                        placeholder="e.g. Regulatory Change"
                                                                        value={riskFormData.sub_risk_name}
                                                                        onChange={e => setRiskFormData({...riskFormData, sub_risk_name: e.target.value})}
                                                                        disabled={!canEditField('sub_risk')}
                                                                    />
                                                                </div>
                                                                <div className="col-span-2">
                                                                    <label className="field-label">Risk Description<span className="text-rose-500 ml-0.5">*</span></label>
                                                                    <textarea
                                                                        className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                        required
                                                                        rows={3}
                                                                        value={riskFormData.description}
                                                                        onChange={e => setRiskFormData({...riskFormData, description: e.target.value})}
                                                                        placeholder="Detailed description of the risk event..."
                                                                        disabled={!canEditField('description')}
                                                                    />
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                                            <div>
                                                <div className="flex items-center justify-between mb-1.5">
                                                    <label className="field-label !mb-0">Owner</label>
                                                    <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md">
                                                        {['department', 'role'].map((type) => (
                                                            <button
                                                                key={type}
                                                                type="button"
                                                                disabled={!canEditOwnerField}
                                                                onClick={() => {
                                                                    setOwnerFormType(type);
                                                                    setRiskFormData({
                                                                        ...riskFormData,
                                                                        owner: type === 'department' ? riskFormData.owner : null,
                                                                        owner_role: type === 'role' ? riskFormData.owner_role : null,
                                                                    });
                                                                }}
                                                                className={clsx(
                                                                    "px-2 py-0.5 rounded-sm text-[10px] font-bold transition-all capitalize disabled:cursor-not-allowed",
                                                                    ownerFormType === type
                                                                        ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400'
                                                                        : 'text-slate-400'
                                                                )}
                                                            >
                                                                {type}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                                {ownerFormType === 'role' ? (
                                                    <select
                                                        className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                        disabled={!canEditOwnerField}
                                                        value={riskFormData.owner_role || ''}
                                                        onChange={e => setRiskFormData({ ...riskFormData, owner_role: e.target.value || null, owner: null })}
                                                    >
                                                        <option value="">-- Select Role --</option>
                                                        {roles.map(r => (
                                                            <option key={r.id} value={r.id}>{r.name}</option>
                                                        ))}
                                                    </select>
                                                ) : (
                                                    <select
                                                        className={clsx(
                                                            "field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500",
                                                            editingRisk?.proposed_metrics?.owner !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        disabled={!canEditOwnerField}
                                                        value={riskFormData.owner || ''}
                                                        onChange={e => {
                                                            const newOwner = e.target.value;
                                                            // If the new owner is already in cross-function, remove it from there
                                                            const existingCross = (riskFormData.cross_function_departments || []).map(String);
                                                            setRiskFormData({
                                                                ...riskFormData,
                                                                owner: newOwner || null,
                                                                owner_role: null,
                                                                cross_function_departments: existingCross.filter(id => id !== String(newOwner))
                                                            });
                                                        }}
                                                    >
                                                        <option value="">-- Select Department --</option>
                                                        {departments.map(d => (
                                                            <option key={d.id} value={d.id}>{d.name}</option>
                                                        ))}
                                                    </select>
                                                )}
                                            </div>
                                            <div>
                                                <label className="field-label">Cross Function Dependency</label>
                                                <select
                                                    className={clsx(
                                                        "field-input",
                                                        editingRisk?.proposed_metrics?.cross_function_departments !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                    )}
                                                    disabled={!canEditField('cross_function_departments')}
                                                    value=""
                                                    onChange={e => {
                                                        const selected = e.target.value;
                                                        if (!selected) return;
                                                        const existing = (riskFormData.cross_function_departments || []).map(String);
                                                        if (existing.includes(selected)) return;
                                                        setRiskFormData({
                                                            ...riskFormData,
                                                            cross_function_departments: [...existing, selected]
                                                        });
                                                    }}
                                                >
                                                    <option value="">-- Select Department --</option>
                                                    {departments
                                                        .filter(d => String(d.id) !== String(riskFormData.owner))
                                                        .map(d => (
                                                            <option key={d.id} value={d.id}>{d.name}</option>
                                                        ))
                                                    }
                                                </select>
                                                <div className="mt-2 flex flex-wrap gap-2">
                                                    {(riskFormData.cross_function_departments || []).map((deptId) => {
                                                        const dept = departments.find(d => String(d.id) === String(deptId));
                                                        const isCrossEditable = canEditField('cross_function_departments');
                                                        return (
                                                            <button
                                                                key={deptId}
                                                                type="button"
                                                                disabled={!isCrossEditable}
                                                                onClick={() => {
                                                                    if (!isCrossEditable) return;
                                                                    setRiskFormData({
                                                                        ...riskFormData,
                                                                        cross_function_departments: (riskFormData.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                                    });
                                                                }}
                                                                className={clsx(
                                                                    "inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300",
                                                                    isCrossEditable ? "hover:bg-slate-100 dark:hover:bg-slate-700 cursor-pointer" : "opacity-60 cursor-not-allowed"
                                                                )}
                                                                title={isCrossEditable ? "Remove department" : "View-only"}
                                                            >
                                                                {dept?.name || `Dept #${deptId}`} {isCrossEditable && <span className="text-slate-400">x</span>}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>

                                            {editingRisk && (
                                                <div className="col-span-1 md:col-span-2 grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                    <div>
                                                        <label className="field-label">Likelihood (1-5)</label>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="5"
                                                            disabled={!canEditField('likelihood')}
                                                            className={clsx(
                                                                "field-input text-center font-bold",
                                                                editingRisk?.proposed_metrics?.likelihood !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            value={riskFormData.likelihood}
                                                            onChange={e => setRiskFormData({...riskFormData, likelihood: e.target.value})}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="field-label">Impact (1-5)</label>
                                                        <input
                                                            type="number"
                                                            min="1"
                                                            max="5"
                                                            disabled={!canEditField('impact')}
                                                            className={clsx(
                                                                "field-input text-center font-bold",
                                                                editingRisk?.proposed_metrics?.impact !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            value={riskFormData.impact}
                                                            onChange={e => setRiskFormData({...riskFormData, impact: e.target.value})}
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="field-label">Weightage</label>
                                                        <select 
                                                            className={clsx(
                                                                "field-input font-bold disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500",
                                                                editingRisk?.proposed_metrics?.weightage !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            value={riskFormData.weightage}
                                                            onChange={e => setRiskFormData({...riskFormData, weightage: e.target.value})}
                                                            disabled={!canEditWeightageField}
                                                        >
                                                            <option value="0.75">0.75 (Low)</option>
                                                            <option value="1">1.0 (Standard)</option>
                                                            <option value="1.25">1.25 (High)</option>
                                                        </select>
                                                    </div>
                                                </div>
                                            )}
                                        </div>

                                    {editingRisk && (
                                    <div className="space-y-4">
                                        <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                            <button
                                                type="button"
                                                onClick={() => setShowAssessment(!showAssessment)}
                                                className="w-full flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                                            >
                                                <div className="flex items-center gap-2 text-[12px] font-bold text-slate-700 dark:text-slate-300">
                                                    <span>Mitigation & Controls</span>
                                                    {!showAssessment && (
                                                        <span className="text-[10px] text-slate-400 font-medium normal-case">(Justification, Controls, Mitigation)</span>
                                                    )}
                                                </div>
                                                {showAssessment ? <ChevronUp size={16} className="text-slate-400" /> : <ChevronDown size={16} className="text-slate-400" />}
                                            </button>
                                            
                                            {showAssessment && (
                                                <div className="p-4 space-y-6 bg-white dark:bg-slate-900 animate-fade-in border-t border-slate-100 dark:border-slate-800">
                                                    <div>
                                                        <label className="field-label flex items-center gap-2">
                                                            Justification / Current Assessment
                                                            {editingRisk && editingRisk.is_justification_acknowledged === false && (
                                                                <>
                                                                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-400">Acknowledgement pending</span>
                                                                    {isRowEditable && (
                                                                        <button type="button" onClick={() => handleAcknowledgeJustification(editingRisk.id)} className="text-[11px] font-bold text-emerald-600 hover:underline inline-flex items-center gap-1">
                                                                            <Check size={12} /> Acknowledge
                                                                        </button>
                                                                    )}
                                                                </>
                                                            )}
                                                        </label>
                                                        <textarea 
                                                            disabled={!canEditField('justification')}
                                                            className={clsx(
                                                                "field-input",
                                                                editingRisk?.proposed_metrics?.justification !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            rows={2}
                                                            value={riskFormData.justification}
                                                            onChange={e => setRiskFormData({...riskFormData, justification: e.target.value})}
                                                            placeholder="Why was this rating given?"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="field-label">Existing Controls</label>
                                                        <textarea 
                                                            disabled={!canEditField('existing_control')}
                                                            className={clsx(
                                                                "field-input",
                                                                editingRisk?.proposed_metrics?.existing_control !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            rows={2}
                                                            value={riskFormData.existing_control}
                                                            onChange={e => setRiskFormData({...riskFormData, existing_control: e.target.value})}
                                                            placeholder="What is already in place?"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="field-label">Mitigation Action</label>
                                                        <textarea 
                                                            disabled={!canEditField('mitigation_action')}
                                                            className={clsx(
                                                                "field-input",
                                                                editingRisk?.proposed_metrics?.mitigation_action !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                            )}
                                                            rows={2}
                                                            value={riskFormData.mitigation_action}
                                                            onChange={e => setRiskFormData({...riskFormData, mitigation_action: e.target.value})}
                                                            placeholder="What steps are being taken?"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                    )}

                                    {editingRisk && (
                                    <div>
                                        <h4 className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 mb-3">Quantification of Impact</h4>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-900/30 p-4 border border-slate-100 dark:border-slate-800 rounded-lg">
                                                <div>
                                                    <label className="field-label">Quantum of Risk (VaR / PBT Impact, INR Cr)</label>
                                                    <input
                                                        type="number" step="0.01" min="0"
                                                        disabled={!canEditField('financial_impact')}
                                                        className={clsx(
                                                            "field-input font-bold",
                                                            editingRisk?.proposed_metrics?.financial_impact !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.financial_impact}
                                                        onChange={e => setRiskFormData({...riskFormData, financial_impact: e.target.value})}
                                                        placeholder="e.g. 5.50"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="field-label">Other Subjective Impact</label>
                                                    <input
                                                        type="text"
                                                        disabled={!canEditField('other_impact')}
                                                        className={clsx(
                                                            "field-input",
                                                            editingRisk?.proposed_metrics?.other_impact !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.other_impact}
                                                        onChange={e => setRiskFormData({...riskFormData, other_impact: e.target.value})}
                                                        placeholder="e.g. Reputation impact"
                                                    />
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {editingRisk && (
                                        <div>
                                            <h4 className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 mb-3">Mitigation Measurability (apply whichever approach fits)</h4>
                                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-900/30 p-4 border border-slate-100 dark:border-slate-800 rounded-lg">
                                                <div>
                                                    <label className="field-label">Threshold</label>
                                                    <input
                                                        type="number" step="0.01"
                                                        disabled={!canEditField('mitigation_threshold')}
                                                        className={clsx(
                                                            "field-input",
                                                            editingRisk?.proposed_metrics?.mitigation_threshold !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.mitigation_threshold}
                                                        onChange={e => setRiskFormData({...riskFormData, mitigation_threshold: e.target.value})}
                                                        placeholder="e.g. 2.0"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="field-label">Target</label>
                                                    <input
                                                        type="number" step="0.01"
                                                        disabled={!canEditField('mitigation_target')}
                                                        className={clsx(
                                                            "field-input",
                                                            editingRisk?.proposed_metrics?.mitigation_target !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.mitigation_target}
                                                        onChange={e => setRiskFormData({...riskFormData, mitigation_target: e.target.value})}
                                                        placeholder="e.g. 1.5"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="field-label">Timeline</label>
                                                    <input
                                                        type="date"
                                                        disabled={!canEditField('mitigation_timeline')}
                                                        className={clsx(
                                                            "field-input",
                                                            editingRisk?.proposed_metrics?.mitigation_timeline !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.mitigation_timeline || ''}
                                                        onChange={e => setRiskFormData({...riskFormData, mitigation_timeline: e.target.value})}
                                                    />
                                                </div>
                                                {editingRisk && riskFormData.mitigation_timeline !== (editingRisk.mitigation_timeline || '') && (
                                                    <div className="md:col-span-2">
                                                        <label className="field-label">Reason for timeline change *</label>
                                                        <textarea
                                                            className="field-input"
                                                            rows={2}
                                                            value={riskFormData.mitigation_timeline_reason || ''}
                                                            onChange={e => setRiskFormData({...riskFormData, mitigation_timeline_reason: e.target.value})}
                                                            placeholder="Why is this timeline being re-dated? Required for admin approval."
                                                        />
                                                    </div>
                                                )}
                                                <div>
                                                    <label className="field-label">% Delta (expected/achieved change)</label>
                                                    <input
                                                        type="number" step="0.01"
                                                        disabled={!canEditField('mitigation_delta_measure')}
                                                        className={clsx(
                                                            "field-input",
                                                            editingRisk?.proposed_metrics?.mitigation_delta_measure !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                        )}
                                                        value={riskFormData.mitigation_delta_measure}
                                                        onChange={e => setRiskFormData({...riskFormData, mitigation_delta_measure: e.target.value})}
                                                        placeholder="e.g. -20"
                                                    />
                                                </div>
                                                <div className="md:col-span-2">
                                                    <label className="flex items-center gap-2 cursor-pointer">
                                                        <input
                                                            type="checkbox"
                                                            disabled={!canEditField('mitigation_linked_to_bplan')}
                                                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 disabled:cursor-not-allowed"
                                                            checked={!!riskFormData.mitigation_linked_to_bplan}
                                                            onChange={e => setRiskFormData({...riskFormData, mitigation_linked_to_bplan: e.target.checked})}
                                                        />
                                                        <span className="field-label mb-0">Linked to overall B-Plan</span>
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                    </div>
                                    </div>

                                {/* Footer: sticky inside the modal body for the desktop edit modal;
                                    in-flow at the bottom of the height-bounded form otherwise (the
                                    edit subpage and the Add modal both bound the form's height). */}
                                <div className={clsx(
                                    "flex justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900",
                                    editingRisk && !isEditRoute
                                        ? "sticky bottom-[-13px] py-4 -mx-4 px-6 z-20 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]"
                                        : "px-6 py-4 bg-slate-50/30 dark:bg-slate-800/20 shrink-0"
                                )}>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            if (isEditRoute) {
                                                navigate(`/projects/${id}/risks/${editingRisk.id}`);
                                            } else if (editingRisk) {
                                                setEditingRisk(null);
                                            } else {
                                                setIsAddModalOpen(false);
                                            }
                                        }}
                                        className="btn-secondary"
                                    >
                                        Cancel
                                    </button>
                                    {editingRisk && canAcknowledge(editingRisk) && (
                                        <button
                                            type="button"
                                            onClick={() => handleAcknowledgeRisk(editingRisk.id)}
                                            title="Confirm the current assessment still holds -- resets aging without editing"
                                            className="btn-secondary"
                                        >
                                            <Check size={16} /> Acknowledge
                                        </button>
                                    )}
                                    <button type="submit" disabled={saving || !isRowEditable} className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed">
                                        {saving ? <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (editingRisk ? <Save size={18} /> : <Plus size={18} />)}
                                        {saving ? 'Processing...' : (editingRisk ? 'Update Entry' : 'Create Entry')}
                                    </button>
                                </div>
                            </form>
                );

                if (isEditRoute && editingRisk) {
                    return (
                        <div className="flex flex-col gap-4 h-full min-h-0 animate-fade-in">
                            <DetailPageHeader title="Update Risk Entry" backTo={`/projects/${id}/risks/${editingRisk.id}`} />
                            <SectionCard noPadding className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden flex flex-col flex-1 min-h-0">
                                {formEl}
                            </SectionCard>
                        </div>
                    );
                }

                if (editingRisk) {
                    return (
                        <Modal isOpen={true} onClose={() => setEditingRisk(null)} title={`Update Risk Entry: ${editingRisk.sub_risk_details?.name || ''}`} hideCloseButton noPadding>
                            {formEl}
                        </Modal>
                    );
                }

                return (
                    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                        <div className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-in">
                            <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50 min-h-[58px]">
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight my-0">New Risk Entry</h2>
                                <button
                                    type="button"
                                    onClick={() => setIsAddModalOpen(false)}
                                    className="p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-700/80 rounded-md transition text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
                                    aria-label="Close modal"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                            {formEl}
                        </div>
                    </div>
                );
            })()}

            {escalateModal && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-in border border-slate-200 dark:border-slate-800">
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-800/50">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-tight my-0">Escalate Risk</h2>
                                <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mt-1">Review and edit who receives the escalation email before sending.</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setEscalateModal(null)}
                                className="p-1.5 hover:bg-slate-200/60 dark:hover:bg-slate-700/80 rounded-md transition text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center"
                                aria-label="Close modal"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="px-6 pt-4">
                            <button
                                type="button"
                                onClick={() => setEscalateDeptHeadsOnly(v => !v)}
                                className={clsx(
                                    "inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition-all",
                                    escalateDeptHeadsOnly
                                        ? "bg-amber-100 dark:bg-amber-500/20 border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-300"
                                        : "bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                                )}
                            >
                                <Crown size={12} /> Department Heads &amp; CXOs
                            </button>
                        </div>
                        <div className="p-6 pt-3 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
                            {['to', 'cc'].map((listName) => {
                                const search = escalateSearch[listName].trim().toLowerCase();
                                const visibleUsers = escalateModal.allUsers.filter(u => {
                                    const name = u.first_name ? `${u.first_name} ${u.last_name}` : u.username;
                                    if (search && !name.toLowerCase().includes(search) && !u.email.toLowerCase().includes(search)) return false;
                                    if (escalateDeptHeadsOnly && !escalateModal.deptHeadIds.has(u.id) && !CXO_EMAILS.has(u.email.toLowerCase())) return false;
                                    return true;
                                });
                                return (
                                <div key={listName} className="space-y-2">
                                    <label className="field-label">{listName === 'to' ? 'To' : 'CC'}</label>
                                    <div className="relative">
                                        <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="text"
                                            value={escalateSearch[listName]}
                                            onChange={(e) => setEscalateSearch(prev => ({ ...prev, [listName]: e.target.value }))}
                                            placeholder="Search name or email..."
                                            className="w-full text-[12px] font-medium pl-8 pr-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white placeholder:text-slate-400"
                                        />
                                    </div>
                                    <div className="bg-slate-50/50 dark:bg-slate-800/50 rounded-xl p-2 border border-slate-100 dark:border-slate-800 max-h-[280px] overflow-y-auto space-y-1">
                                        {visibleUsers.length === 0 && (
                                            <div className="text-[11px] font-medium text-slate-400 text-center py-4">No matching recipients.</div>
                                        )}
                                        {visibleUsers.map(u => {
                                            const isSelected = escalateModal[listName].includes(u.id);
                                            return (
                                                <div
                                                    key={u.id}
                                                    onClick={() => toggleEscalateUser(listName, u.id)}
                                                    className={clsx(
                                                        "flex items-center justify-between gap-2 p-2 rounded-lg transition-all cursor-pointer",
                                                        isSelected ? "bg-white dark:bg-slate-800 border border-amber-200 dark:border-amber-500/30 shadow-sm" : "hover:bg-white/50 dark:hover:bg-slate-800/50 border border-transparent"
                                                    )}
                                                >
                                                    <div className="min-w-0">
                                                        <div className="text-[12px] font-bold text-slate-900 dark:text-white truncate">{u.first_name ? `${u.first_name} ${u.last_name}` : u.username}</div>
                                                        <div className="text-[10px] font-medium text-slate-500 dark:text-slate-400 truncate">{u.email}</div>
                                                    </div>
                                                    <div className={clsx(
                                                        "h-4 w-4 shrink-0 rounded flex items-center justify-center transition-all",
                                                        isSelected ? "bg-amber-600 text-white shadow-sm" : "bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800"
                                                    )}>
                                                        {isSelected && <Check size={10} strokeWidth={4} />}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                                );
                            })}
                        </div>
                        <div className="flex justify-end gap-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 px-6 py-4 shrink-0">
                            <button type="button" onClick={() => setEscalateModal(null)} className="btn-secondary">Cancel</button>
                            <button
                                type="button"
                                disabled={escalateSending}
                                onClick={sendEscalation}
                                className="btn-primary disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {escalateSending ? <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : <AlertTriangle size={16} />}
                                {escalateSending ? 'Sending...' : 'Send Escalation Email'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {viewerUrl && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/80 backdrop-blur-sm animate-fade-in">
                    <div className="w-full h-full max-w-6xl bg-white dark:bg-slate-900 rounded-lg shadow-2xl overflow-hidden flex flex-col animate-slide-in border border-slate-200 dark:border-slate-800">
                        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-white dark:bg-slate-900">
                            <div className="flex items-center gap-3">
                                <div className="h-8 w-8 rounded-md bg-blue-50 flex items-center justify-center text-blue-600">
                                    <FileText size={18} />
                                </div>
                                <h3 className="font-bold text-slate-900">Document Viewer</h3>
                            </div>
                            <div className="flex items-center gap-2">
                                <a 
                                    href={viewerUrl} 
                                    download 
                                    className="btn-secondary py-1.5 px-3 flex items-center gap-2 text-sm"
                                >
                                    <Download size={14} /> Download
                                </a>
                                <button 
                                    onClick={() => setViewerUrl(null)} 
                                    className="p-2 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 bg-slate-100 p-2 flex items-center justify-center overflow-auto">
                            {(() => {
                                const ext = viewerUrl.split('.').pop()?.toLowerCase().split('?')[0];
                                if (ext === 'pdf') {
                                    return (
                                        <iframe
                                            src={`${viewerUrl}#toolbar=1&navpanes=0&scrollbar=1`}
                                            className="w-full h-full rounded border border-slate-200 bg-white"
                                            title="PDF Viewer"
                                        />
                                    );
                                }
                                if (['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp'].includes(ext)) {
                                    return <img src={viewerUrl} alt="Attachment preview" className="max-w-full max-h-full rounded border border-slate-200 bg-white object-contain" />;
                                }
                                if (['xls', 'xlsx', 'csv'].includes(ext)) {
                                    return <SpreadsheetPreview url={viewerUrl} />;
                                }
                                if (ext === 'docx') {
                                    return <DocxPreview url={viewerUrl} />;
                                }
                                return (
                                    <div className="text-center text-slate-500 dark:text-slate-400 p-8">
                                        <FileText size={32} className="mx-auto mb-3 opacity-40" />
                                        <p className="font-semibold">Preview isn't available for this file type.</p>
                                        <p className="text-sm mt-1">Use Download above to open it.</p>
                                    </div>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}

            {/* Premium details preview modal for approval requests */}
            {selectedApproval && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-6xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-in border border-slate-200 dark:border-slate-800">
                        <div className="px-6 py-4 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                            <div className="flex items-center gap-3">
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                            {selectedApproval.risk_entry_details?.sub_risk_details?.name || selectedApproval.payload?.sub_risk_name || 'Risk Details'}
                                        </h2>
                                        <span className={clsx(
                                            "px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider",
                                            selectedApproval.request_type === 'CREATE' ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300" : "bg-amber-100 text-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                        )}>
                                            {selectedApproval.request_type === 'CREATE' ? 'New Risk Proposal' : 'Risk Change Proposal'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                        Category: <strong className="text-slate-700 dark:text-slate-300">{selectedApproval.risk_entry_details?.category_name || getCategoryNameBySubRisk(selectedApproval.payload?.sub_risk || selectedApproval.payload?.sub_risk_id) || '-'}</strong>
                                        {project?.code ? ` • Project: ${project.code}` : ''}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <button
                                    onClick={() => setSelectedApproval(null)}
                                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md transition border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-500 dark:text-slate-400"
                                >
                                    <X size={18} />
                                </button>
                            </div>
                        </div>

                        <div className="p-7 overflow-y-auto space-y-7">
                            {/* Reusable Editable Risk Metrics Section */}
                            <div className="bg-slate-50 dark:bg-slate-800/40 p-5 rounded-lg border border-slate-100 dark:border-slate-800 space-y-5">
                                <h3 className="text-xs font-normal text-slate-400">Risk Metrics (L, I, W, Score)</h3>
                                <div className="grid grid-cols-4 gap-5">
                                    <div>
                                        <label className="text-[10px] font-normal text-slate-400 block mb-1">Likelihood</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-normal text-slate-800 dark:text-slate-200"
                                            value={approvalForm.likelihood}
                                            onChange={e => setApprovalForm({ ...approvalForm, likelihood: parseInt(e.target.value) })}
                                        >
                                            {[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v}</option>)}
                                        </select>
                                        {selectedApproval.request_type === 'UPDATE' && (
                                            <span className="text-[10px] text-slate-400 block mt-1">
                                                Previous: <strong className="text-slate-500 line-through">{selectedApproval.risk_entry_details?.likelihood}</strong>
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-normal text-slate-400 block mb-1">Impact</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-normal text-slate-800 dark:text-slate-200"
                                            value={approvalForm.impact}
                                            onChange={e => setApprovalForm({ ...approvalForm, impact: parseInt(e.target.value) })}
                                        >
                                            {[1, 2, 3, 4, 5].map(v => <option key={v} value={v}>{v}</option>)}
                                        </select>
                                        {selectedApproval.request_type === 'UPDATE' && (
                                            <span className="text-[10px] text-slate-400 block mt-1">
                                                Previous: <strong className="text-slate-500 line-through">{selectedApproval.risk_entry_details?.impact}</strong>
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-normal text-slate-400 block mb-1">Weightage</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-normal text-slate-800 dark:text-slate-200"
                                            value={approvalForm.weightage}
                                            onChange={e => setApprovalForm({ ...approvalForm, weightage: e.target.value })}
                                        >
                                            <option value="0.75">0.75</option>
                                            <option value="1">1.0</option>
                                            <option value="1.25">1.25</option>
                                        </select>
                                        {selectedApproval.request_type === 'UPDATE' && (
                                            <span className="text-[10px] text-slate-400 block mt-1">
                                                Previous: <strong className="text-slate-500 line-through">{selectedApproval.risk_entry_details?.weightage}</strong>
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <label className="text-[10px] font-normal text-slate-400 block mb-1">Calculated Score</label>
                                        <div className="flex flex-col">
                                            <span className={clsx(
                                                "inline-block px-2.5 py-1.5 rounded-sm font-normal text-[12px] border mt-0.5 w-max",
                                                getScoreBadge((approvalForm.likelihood * approvalForm.impact * Number(approvalForm.weightage)) / 5)
                                            )}>
                                                {((approvalForm.likelihood * approvalForm.impact * Number(approvalForm.weightage)) / 5).toFixed(1)}
                                            </span>
                                            {selectedApproval.request_type === 'UPDATE' && (
                                                <span className="text-[10px] text-slate-400 block mt-1">
                                                    Previous: <strong className="text-slate-500 line-through">{Number(selectedApproval.risk_entry_details?.risk_score).toFixed(1)}</strong>
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {selectedApproval.request_type === 'CREATE' ? (
                                <div className="space-y-5">
                                    {/* Sub-risk and category */}
                                    <div className="grid grid-cols-2 gap-5">
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block">Category</span>
                                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                {getCategoryNameBySubRisk(selectedApproval.payload.sub_risk) || getCategoryNameBySubRisk(selectedApproval.payload.sub_risk_id) || '-'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block">Sub-Risk</span>
                                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                {getSubRiskName(selectedApproval.payload.sub_risk) || selectedApproval.payload.sub_risk_name}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Description */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-normal text-slate-400 block mb-1">Risk Description</span>
                                        {isEditingApproval ? (
                                            <textarea
                                                className="w-full text-xs p-2.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                rows={3}
                                                value={approvalEditPayload.description || ''}
                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, description: e.target.value })}
                                            />
                                        ) : (
                                            <p className="text-sm text-slate-700 dark:text-slate-350 bg-slate-50 dark:bg-slate-800/40 p-3 rounded leading-relaxed border border-slate-100 dark:border-slate-800">
                                                {selectedApproval.payload.description || '-'}
                                            </p>
                                        )}
                                    </div>

                                    {/* Ownership */}
                                    <div className="grid grid-cols-1 gap-5 border-t border-slate-100 dark:border-slate-800 pt-4 md:grid-cols-2">
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block">Owner Department</span>
                                            {isEditingApproval ? (
                                                <select
                                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200 mt-1"
                                                    value={approvalEditPayload.owner || ''}
                                                    onChange={e => {
                                                        const newOwner = e.target.value;
                                                        const existingCross = (approvalEditPayload.cross_function_departments || []).map(String);
                                                        setApprovalEditPayload({
                                                            ...approvalEditPayload,
                                                            owner: newOwner || null,
                                                            cross_function_departments: existingCross.filter(id => id !== String(newOwner))
                                                        });
                                                    }}
                                                >
                                                    <option value="">-- Select Department --</option>
                                                    {departments.map(d => (
                                                        <option key={d.id} value={d.id}>{d.name}</option>
                                                    ))}
                                                </select>
                                            ) : (
                                                <span className="text-xs font-normal text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded inline-block mt-1">
                                                    {getDeptName(selectedApproval.payload.owner)}
                                                </span>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block">Cross-Function Departments</span>
                                            {isEditingApproval ? (
                                                <div className="mt-1">
                                                    <select
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs text-slate-800 dark:text-slate-200"
                                                        value=""
                                                        onChange={e => {
                                                            const selected = e.target.value;
                                                            if (!selected) return;
                                                            const existing = (approvalEditPayload.cross_function_departments || []).map(String);
                                                            if (existing.includes(selected)) return;
                                                            setApprovalEditPayload({
                                                                ...approvalEditPayload,
                                                                cross_function_departments: [...existing, selected]
                                                            });
                                                        }}
                                                    >
                                                        <option value="">-- Add Department --</option>
                                                        {departments
                                                            .filter(d => String(d.id) !== String(approvalEditPayload.owner))
                                                            .map(d => (
                                                                <option key={d.id} value={d.id}>{d.name}</option>
                                                            ))
                                                        }
                                                    </select>
                                                    <div className="mt-2 flex flex-wrap gap-1">
                                                        {(approvalEditPayload.cross_function_departments || []).map((deptId) => {
                                                            const dept = departments.find(d => String(d.id) === String(deptId));
                                                            return (
                                                                <button
                                                                    key={deptId}
                                                                    type="button"
                                                                    onClick={() => setApprovalEditPayload({
                                                                        ...approvalEditPayload,
                                                                        cross_function_departments: (approvalEditPayload.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                                    })}
                                                                    className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                                    title="Remove department"
                                                                >
                                                                    {dept?.name || `Dept #${deptId}`} <span className="text-slate-400">×</span>
                                                                </button>
                                                            );
                                                        })}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {(selectedApproval.payload.cross_function_departments || []).length === 0 ? (
                                                        <span className="text-xs text-slate-400 italic">None</span>
                                                    ) : (
                                                        selectedApproval.payload.cross_function_departments.map(id => (
                                                            <span key={id} className="text-[10px] font-normal text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                                                {getDeptName(id)}
                                                            </span>
                                                        ))
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Qualitative controls */}
                                    <div className="space-y-4 border-t border-slate-100 dark:border-slate-800 pt-4">
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block mb-1">Justification</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.justification || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, justification: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-normal bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.justification || '-'}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block mb-1">Existing Controls</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.existing_control || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, existing_control: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-normal bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.existing_control || '-'}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-normal text-slate-400 block mb-1">Mitigation Action</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.mitigation_action || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, mitigation_action: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-normal bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.mitigation_action || '-'}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Quantification of Impact */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-normal text-slate-400 block mb-2">Quantification of Impact</span>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-amber-50/20 dark:bg-amber-950/10 p-4 rounded-lg border border-amber-100/20 dark:border-amber-900/30">
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Quantum of Risk (VaR / PBT Impact, INR Cr)</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01" min="0"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 font-normal"
                                                        value={approvalEditPayload.financial_impact !== undefined && approvalEditPayload.financial_impact !== null ? approvalEditPayload.financial_impact : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, financial_impact: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">
                                                        {selectedApproval.payload.financial_impact !== undefined && selectedApproval.payload.financial_impact !== null && selectedApproval.payload.financial_impact !== '' ? `INR ${selectedApproval.payload.financial_impact} Cr` : '-'}
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Other Subjective Impact</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="text"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.other_impact || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, other_impact: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-350 italic">
                                                        {selectedApproval.payload.other_impact || '-'}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Mitigation Measurability */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-normal text-slate-400 block mb-2">Mitigation Measurability</span>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5 bg-amber-50/20 dark:bg-amber-950/10 p-4 rounded-lg border border-amber-100/20 dark:border-amber-900/30">
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Threshold</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_threshold !== undefined && approvalEditPayload.mitigation_threshold !== null ? approvalEditPayload.mitigation_threshold : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_threshold: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_threshold ?? '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Target</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_target !== undefined && approvalEditPayload.mitigation_target !== null ? approvalEditPayload.mitigation_target : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_target: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_target ?? '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Timeline</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="date"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_timeline || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_timeline: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_timeline || '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">% Delta</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_delta_measure !== undefined && approvalEditPayload.mitigation_delta_measure !== null ? approvalEditPayload.mitigation_delta_measure : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_delta_measure: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_delta_measure ?? '-'}</span>
                                                )}
                                            </div>
                                            <div className="md:col-span-2">
                                                <label className="flex items-center gap-2 cursor-pointer">
                                                    {isEditingApproval ? (
                                                        <input
                                                            type="checkbox"
                                                            className="h-4 w-4 rounded border-slate-300 dark:border-slate-700"
                                                            checked={!!approvalEditPayload.mitigation_linked_to_bplan}
                                                            onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_linked_to_bplan: e.target.checked})}
                                                        />
                                                    ) : (
                                                        <span className={clsx("h-2.5 w-2.5 rounded-full", selectedApproval.payload.mitigation_linked_to_bplan ? "bg-emerald-500" : "bg-slate-300 dark:bg-slate-700")} />
                                                    )}
                                                    <span className="text-[10px] font-normal text-slate-400">Linked to overall B-Plan</span>
                                                </label>
                                            </div>
                                            <div className="md:col-span-2">
                                                <span className="text-[10px] font-normal text-slate-400 block mb-1">Owner Position</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="text"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.owner_position || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, owner_position: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-normal text-amber-800 dark:text-amber-300">{selectedApproval.payload.owner_position || '-'}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-5">
                                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 p-3.5 bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800/40 rounded-xl text-xs text-indigo-900 dark:text-indigo-200 shadow-xs">
                                        <div className="flex items-center gap-2">
                                            <AlertCircle size={15} className="shrink-0 text-indigo-600 dark:text-indigo-400" />
                                            <span className="font-semibold">Complete Risk Profile: Current active values alongside proposed changes (modifications highlighted).</span>
                                        </div>
                                        {selectedApproval.requested_by_name && (
                                            <div className="text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                                                Proposed by <strong className="text-slate-700 dark:text-slate-200">{selectedApproval.requested_by_name}</strong>
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-5">
                                        {(isFieldEdited('description') || showFullRiskRow) && (
                                            <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Risk Description</span>
                                                    {isFieldEdited('description') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-700 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('description') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.description || <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('description') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.description ?? selectedApproval.risk_entry_details?.description ?? ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, description: e.target.value })}
                                                            />
                                                        ) : (
                                                            <p className={clsx("font-normal leading-relaxed", isFieldEdited('description') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.description !== undefined ? selectedApproval.payload.description : selectedApproval.risk_entry_details?.description) || <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Owner / Department comparison */}
                                        {(isFieldEdited('owner') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Owner / Department</span>
                                                    {isFieldEdited('owner') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('owner') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {getDeptName(selectedApproval.risk_entry_details?.owner)}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('owner') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <select
                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1 text-xs text-slate-800 dark:text-slate-200"
                                                                value={approvalEditPayload.owner ?? selectedApproval.risk_entry_details?.owner ?? ''}
                                                                onChange={e => {
                                                                    const newOwner = e.target.value;
                                                                    const existingCross = (approvalEditPayload.cross_function_departments || []).map(String);
                                                                    setApprovalEditPayload({
                                                                        ...approvalEditPayload,
                                                                        owner: newOwner || null,
                                                                        cross_function_departments: existingCross.filter(id => id !== String(newOwner))
                                                                    });
                                                                }}
                                                            >
                                                                <option value="">-- Select Department --</option>
                                                                {departments.map(d => (
                                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                                ))}
                                                            </select>
                                                        ) : (
                                                            <p className={clsx("font-normal leading-relaxed", isFieldEdited('owner') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {getDeptName(selectedApproval.payload?.owner !== undefined ? selectedApproval.payload.owner : selectedApproval.risk_entry_details?.owner)}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Cross-function Departments comparison */}
                                        {(isFieldEdited('cross_function_departments') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Cross Function Departments</span>
                                                    {isFieldEdited('cross_function_departments') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            {(selectedApproval.risk_entry_details?.cross_function_departments || []).length === 0 ? (
                                                                <span className="text-xs text-slate-400 italic">None</span>
                                                            ) : (
                                                                selectedApproval.risk_entry_details.cross_function_departments.map(id => (
                                                                    <span key={id} className="text-[10px] font-normal text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                                                        {getDeptName(id)}
                                                                    </span>
                                                                ))
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('cross_function_departments') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <div className="space-y-1.5">
                                                                <select
                                                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1 text-xs text-slate-800 dark:text-slate-200"
                                                                    value=""
                                                                    onChange={e => {
                                                                        const selected = e.target.value;
                                                                        if (!selected) return;
                                                                        const existing = (approvalEditPayload.cross_function_departments || []).map(String);
                                                                        if (existing.includes(selected)) return;
                                                                        setApprovalEditPayload({
                                                                            ...approvalEditPayload,
                                                                            cross_function_departments: [...existing, selected]
                                                                        });
                                                                    }}
                                                                >
                                                                    <option value="">-- Add Department --</option>
                                                                    {departments
                                                                        .filter(d => String(d.id) !== String(approvalEditPayload.owner))
                                                                        .map(d => (
                                                                            <option key={d.id} value={d.id}>{d.name}</option>
                                                                        ))
                                                                    }
                                                                </select>
                                                                <div className="flex flex-wrap gap-1 mt-1">
                                                                    {(approvalEditPayload.cross_function_departments || []).map((deptId) => {
                                                                        const dept = departments.find(d => String(d.id) === String(deptId));
                                                                        return (
                                                                            <button
                                                                                key={deptId}
                                                                                type="button"
                                                                                onClick={() => setApprovalEditPayload({
                                                                                    ...approvalEditPayload,
                                                                                    cross_function_departments: (approvalEditPayload.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                                                })}
                                                                                className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-[9px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                                                title="Remove department"
                                                                            >
                                                                                {dept?.name || `Dept #${deptId}`} <span className="text-slate-400">×</span>
                                                                            </button>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <div className="flex flex-wrap gap-1 mt-1">
                                                                {((selectedApproval.payload?.cross_function_departments !== undefined ? selectedApproval.payload.cross_function_departments : selectedApproval.risk_entry_details?.cross_function_departments) || []).length === 0 ? (
                                                                    <span className="text-xs text-slate-400 italic">None</span>
                                                                ) : (
                                                                    (selectedApproval.payload?.cross_function_departments !== undefined ? selectedApproval.payload.cross_function_departments : selectedApproval.risk_entry_details?.cross_function_departments).map(id => (
                                                                        <span key={id} className={clsx("text-[10px] px-2 py-0.5 rounded border", isFieldEdited('cross_function_departments') ? "text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 font-semibold" : "text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700 font-normal")}>
                                                                            {getDeptName(id)}
                                                                        </span>
                                                                    ))
                                                                )}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Justification comparison */}
                                        {(isFieldEdited('justification') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Justification</span>
                                                    {isFieldEdited('justification') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <div className={clsx("leading-relaxed", isFieldEdited('justification') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.justification || <span className="italic opacity-50">Empty</span>}
                                                        </div>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('justification') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.justification ?? selectedApproval.risk_entry_details?.justification ?? ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, justification: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className={clsx("font-normal leading-relaxed", isFieldEdited('justification') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.justification !== undefined ? selectedApproval.payload.justification : selectedApproval.risk_entry_details?.justification) || <span className="italic opacity-50">Empty</span>}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Existing Controls comparison */}
                                        {(isFieldEdited('existing_control') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Existing Controls</span>
                                                    {isFieldEdited('existing_control') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <div className={clsx("leading-relaxed", isFieldEdited('existing_control') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.existing_control || <span className="italic opacity-50">Empty</span>}
                                                        </div>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('existing_control') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.existing_control ?? selectedApproval.risk_entry_details?.existing_control ?? ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, existing_control: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className={clsx("font-normal leading-relaxed", isFieldEdited('existing_control') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.existing_control !== undefined ? selectedApproval.payload.existing_control : selectedApproval.risk_entry_details?.existing_control) || <span className="italic opacity-50">Empty</span>}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Mitigation Action comparison */}
                                        {(isFieldEdited('mitigation_action') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Mitigation Action</span>
                                                    {isFieldEdited('mitigation_action') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <div className={clsx("leading-relaxed", isFieldEdited('mitigation_action') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.mitigation_action || <span className="italic opacity-50">Empty</span>}
                                                        </div>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('mitigation_action') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                                rows={2}
                                                                value={approvalEditPayload.mitigation_action ?? selectedApproval.risk_entry_details?.mitigation_action ?? ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, mitigation_action: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className={clsx("font-normal leading-relaxed", isFieldEdited('mitigation_action') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.mitigation_action !== undefined ? selectedApproval.payload.mitigation_action : selectedApproval.risk_entry_details?.mitigation_action) || <span className="italic opacity-50">Empty</span>}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Trend comparison */}
                                        {(isFieldEdited('trend') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Trend</span>
                                                    {isFieldEdited('trend') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <div className={clsx("leading-relaxed capitalize", isFieldEdited('trend') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.trend || 'new'}
                                                        </div>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('trend') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <select
                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1 text-xs text-slate-800 dark:text-slate-200 capitalize"
                                                                value={approvalEditPayload.trend ?? selectedApproval.risk_entry_details?.trend ?? 'new'}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, trend: e.target.value })}
                                                            >
                                                                <option value="new">New</option>
                                                                <option value="stable">Stable</option>
                                                                <option value="improving">Improving</option>
                                                                <option value="deteriorating">Deteriorating</option>
                                                            </select>
                                                        ) : (
                                                            <div className={clsx("leading-relaxed capitalize", isFieldEdited('trend') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.trend !== undefined ? selectedApproval.payload.trend : selectedApproval.risk_entry_details?.trend) || 'new'}
                                                            </div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Financial Impact comparison */}
                                        {(isFieldEdited('financial_impact') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Quantum of Risk (VaR / PBT Impact, INR Cr)</span>
                                                    {isFieldEdited('financial_impact') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('financial_impact') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.financial_impact !== undefined && selectedApproval.risk_entry_details?.financial_impact !== null && selectedApproval.risk_entry_details?.financial_impact !== '' ? `INR ${selectedApproval.risk_entry_details.financial_impact} Cr` : <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('financial_impact') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input 
                                                                type="number" step="0.01" min="0"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal" 
                                                                value={approvalEditPayload.financial_impact !== undefined && approvalEditPayload.financial_impact !== null ? approvalEditPayload.financial_impact : (selectedApproval.risk_entry_details?.financial_impact ?? '')}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, financial_impact: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className={clsx("leading-relaxed", isFieldEdited('financial_impact') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(() => {
                                                                    const val = selectedApproval.payload?.financial_impact !== undefined ? selectedApproval.payload.financial_impact : selectedApproval.risk_entry_details?.financial_impact;
                                                                    return (val !== undefined && val !== null && val !== '') ? `INR ${val} Cr` : <span className="italic opacity-50">Empty</span>;
                                                                })()}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Other Subjective Impact comparison */}
                                        {(isFieldEdited('other_impact') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Other Subjective Impact</span>
                                                    {isFieldEdited('other_impact') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('other_impact') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.other_impact || <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('other_impact') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type="text"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                value={approvalEditPayload.other_impact ?? selectedApproval.risk_entry_details?.other_impact ?? ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, other_impact: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className={clsx("leading-relaxed", isFieldEdited('other_impact') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.other_impact !== undefined ? selectedApproval.payload.other_impact : selectedApproval.risk_entry_details?.other_impact) || <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Mitigation Measurability comparisons */}
                                        {[
                                            { field: 'mitigation_threshold', label: 'Threshold', type: 'number' },
                                            { field: 'mitigation_target', label: 'Target', type: 'number' },
                                            { field: 'mitigation_timeline', label: 'Timeline', type: 'date' },
                                            { field: 'mitigation_delta_measure', label: '% Delta', type: 'number' },
                                        ].map(({ field, label, type }) => (isFieldEdited(field) || showFullRiskRow) && (
                                            <div key={field} className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>{label}</span>
                                                    {isFieldEdited(field) ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited(field) ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.[field] ?? <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited(field) ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type={type} step={type === 'number' ? '0.01' : undefined}
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-normal"
                                                                value={approvalEditPayload[field] !== undefined && approvalEditPayload[field] !== null ? approvalEditPayload[field] : (selectedApproval.risk_entry_details?.[field] ?? '')}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, [field]: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className={clsx("leading-relaxed", isFieldEdited(field) ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.[field] !== undefined ? selectedApproval.payload[field] : selectedApproval.risk_entry_details?.[field]) ?? <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        {isFieldEdited('mitigation_timeline') && selectedApproval.payload?.mitigation_timeline_reason && (
                                            <div className="rounded-lg border border-amber-200 dark:border-amber-800 bg-amber-50/50 dark:bg-amber-950/10 p-4">
                                                <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1 uppercase tracking-wide">Reason for timeline change</span>
                                                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">{selectedApproval.payload.mitigation_timeline_reason}</p>
                                            </div>
                                        )}

                                        {(isFieldEdited('mitigation_linked_to_bplan') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Linked to overall B-Plan</span>
                                                    {isFieldEdited('mitigation_linked_to_bplan') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('mitigation_linked_to_bplan') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.mitigation_linked_to_bplan ? 'Yes' : 'No'}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('mitigation_linked_to_bplan') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type="checkbox"
                                                                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700"
                                                                checked={approvalEditPayload.mitigation_linked_to_bplan !== undefined ? !!approvalEditPayload.mitigation_linked_to_bplan : !!selectedApproval.risk_entry_details?.mitigation_linked_to_bplan}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_linked_to_bplan: e.target.checked})}
                                                            />
                                                        ) : (
                                                            <p className={clsx("leading-relaxed", isFieldEdited('mitigation_linked_to_bplan') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.mitigation_linked_to_bplan !== undefined ? selectedApproval.payload.mitigation_linked_to_bplan : selectedApproval.risk_entry_details?.mitigation_linked_to_bplan) ? 'Yes' : 'No'}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {(isFieldEdited('owner_position') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-500 dark:text-slate-400 flex justify-between items-center">
                                                    <span>Owner Position</span>
                                                    {isFieldEdited('owner_position') ? (
                                                        <span className="px-1.5 py-0.5 rounded text-[8px] font-bold bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400">MODIFIED</span>
                                                    ) : (
                                                        <span className="text-[8px] text-slate-400 font-medium">UNCHANGED</span>
                                                    )}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-4 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-normal text-slate-400 block mb-1">Current</span>
                                                        <p className={clsx("leading-relaxed", isFieldEdited('owner_position') ? "text-slate-500 line-through" : "text-slate-700 dark:text-slate-300")}>
                                                            {selectedApproval.risk_entry_details?.owner_position || <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className={clsx("p-4", isFieldEdited('owner_position') ? "bg-amber-50/20 dark:bg-amber-950/10" : "bg-white dark:bg-slate-900")}>
                                                        <span className="text-[9px] font-normal text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type="text"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                value={approvalEditPayload.owner_position ?? selectedApproval.risk_entry_details?.owner_position ?? ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, owner_position: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className={clsx("leading-relaxed", isFieldEdited('owner_position') ? "text-slate-800 dark:text-slate-200 font-semibold" : "text-slate-600 dark:text-slate-400")}>
                                                                {(selectedApproval.payload?.owner_position !== undefined ? selectedApproval.payload.owner_position : selectedApproval.risk_entry_details?.owner_position) || <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            )}
                        </div>

                        {canEditApprovals() && (
                            <div className="p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/50 flex flex-col gap-3">
                                <div className={clsx(
                                    "mb-3 flex items-start gap-2 rounded-lg px-3 py-2 text-[12px] font-semibold",
                                    selectedApproval.request_type === 'CREATE'
                                        ? "border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-500/20 dark:bg-rose-500/10 dark:text-rose-300"
                                        : "border border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/20 dark:bg-amber-500/10 dark:text-amber-300"
                                )}>
                                    <ShieldCheck size={14} className="mt-0.5 shrink-0" />
                                    <span>
                                        {selectedApproval.request_type === 'CREATE'
                                            ? 'Approving will add this risk to every project.'
                                            : 'Approving will apply this change to this project only.'}
                                    </span>
                                </div>
                                {isEditingApproval ? (
                                    <div className="flex justify-end gap-2.5">
                                        <button
                                            type="button"
                                            onClick={handleCancelApprovalEdit}
                                            className="btn-secondary"
                                        >
                                            <X size={16} /> Cancel
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleSaveApprovalEdit}
                                            disabled={saving}
                                            className="h-10 px-5 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-sm shadow-md disabled:opacity-50"
                                        >
                                            <Save size={16} /> {saving ? 'Saving...' : 'Save Changes'}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex justify-end gap-2.5">
                                        <button
                                            type="button"
                                            onClick={async () => {
                                                const ok = await handleApproval(selectedApproval.id, 'reject');
                                                if (ok) setSelectedApproval(null);
                                            }}
                                            className="btn-secondary"
                                        >
                                            <X size={16} /> Reject Request
                                        </button>

                                        {selectedApproval.status === 'PENDING' && (
                                            <button
                                                type="button"
                                                onClick={handleStartApprovalEdit}
                                                className="h-10 px-5 inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/30 dark:border-indigo-800/50 dark:text-indigo-400 dark:hover:bg-indigo-950/50 font-semibold text-sm shadow-sm"
                                            >
                                                <Edit2 size={16} /> Edit Proposed
                                            </button>
                                        )}

                                        <button
                                            type="button"
                                            onClick={async () => {
                                                const ok = await handleApproval(selectedApproval.id, 'approve', {
                                                    likelihood: approvalForm.likelihood,
                                                    impact: approvalForm.impact,
                                                    weightage: approvalForm.weightage
                                                });
                                                if (ok) setSelectedApproval(null);
                                            }}
                                            className="btn-primary"
                                        >
                                            <Check size={16} /> Approve Request
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Rejection Reason Modal */}
            <Modal
                isOpen={rejectionModalOpen}
                onClose={() => setRejectionModalOpen(false)}
                title="Reason for Rejection"
                footer={
                    <>
                        <button type="button" onClick={() => setRejectionModalOpen(false)} className="btn-secondary">
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={submitRejection}
                            disabled={saving || !rejectionReason.trim()}
                            className="h-10 px-5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition disabled:opacity-50"
                        >
                            {saving ? 'Rejecting...' : 'Confirm Rejection'}
                        </button>
                    </>
                }
            >
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                        Please provide a reason for rejecting this request:
                    </label>
                    <textarea
                        autoFocus
                        className="w-full min-h-[100px] p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                        placeholder="Type rejection comment here..."
                        value={rejectionReason}
                        onChange={(e) => setRejectionReason(e.target.value)}
                    />
                </div>
            </Modal>

            {/* Approval Note Modal */}
            <Modal
                isOpen={approvalNoteModalOpen}
                onClose={() => setApprovalNoteModalOpen(false)}
                title="Approve Request"
                footer={
                    <>
                        <button type="button" onClick={() => setApprovalNoteModalOpen(false)} className="btn-secondary">
                            Cancel
                        </button>
                        <button type="button" onClick={submitApproval} disabled={saving} className="btn-primary disabled:opacity-50">
                            {saving ? 'Approving...' : 'Confirm Approval'}
                        </button>
                    </>
                }
            >
                <div>
                    <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">
                        Add a note explaining this approval (optional):
                    </label>
                    <textarea
                        autoFocus
                        className="w-full min-h-[100px] p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-900 dark:text-white text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50"
                        placeholder="Type approval comment here (optional)..."
                        value={approvalNote}
                        onChange={(e) => setApprovalNote(e.target.value)}
                    />
                </div>
            </Modal>
        </>
    );
};

export default ProjectRiskSheet;
