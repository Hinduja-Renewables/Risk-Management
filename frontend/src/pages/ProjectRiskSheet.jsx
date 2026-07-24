import React, { useEffect, useState, useRef } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import SectionCard from '../components/common/SectionCard';
import Skeleton from '../components/common/Skeleton';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { Edit2, Trash2, X, ChevronRight, ChevronLeft, Save, Plus, AlertCircle, AlertTriangle, TrendingUp, TrendingDown, Minus, Paperclip, FileText, Download, ExternalLink, Check, ShieldCheck, Filter, ChevronDown, ChevronUp, Calendar } from 'lucide-react';
import PageTitleBar from '../components/common/PageTitleBar';
import clsx from 'clsx';
import Modal from '../components/common/Modal';

const KpiCard = ({ label, value, sub, icon: Icon, theme = 'rose', editable, inputType, onSave, footer }) => {
    const [editing, setEditing] = React.useState(false);
    const [inputVal, setInputVal] = React.useState('');
    const themes = {
      rose: { bg: 'bg-[#fef2f2]', icon: 'text-[#ef4444]' },
      emerald: { bg: 'bg-[#f0fdf4]', icon: 'text-[#10b981]' },
      blue: { bg: 'bg-[#eff6ff]', icon: 'text-[#3b82f6]' },
      amber: { bg: 'bg-[#fffbeb]', icon: 'text-[#f59e0b]' },
      indigo: { bg: 'bg-[#eef2ff]', icon: 'text-[#6366f1]' },
    };
    const style = themes[theme] || themes.rose;

    const handleClick = () => {
      if (!editable) return;
      // Parse existing date value or empty
      const isDate = value && value !== 'TBD' && value !== 'Pending';
      setInputVal(isDate ? value : '');
      setEditing(true);
    };

    const handleChange = async (e) => {
      const val = e.target.value;
      setInputVal(val);
      if (onSave) {
        try { await onSave(val); } catch {}
      }
      setEditing(false);
    };
  
    return (
      <div className="bg-white dark:bg-slate-900 rounded-2xl px-5 py-4 shadow-[0_1px_3px_rgba(0,0,0,0.1)] border border-[#f1f5f9] dark:border-slate-800 flex flex-col min-h-[130px] relative transition-all duration-300 group/kpi">
        <div className="flex justify-between items-start mb-1">
          <h4 className="text-[14px] font-normal text-[#64748b] leading-[1.3] max-w-[140px] pt-1">
            {label}
          </h4>
          {Icon && (
            <div className={clsx("p-2.5 rounded-[12px] shrink-0", style.bg, style.icon)}>
              <Icon size={18} strokeWidth={2.5} />
            </div>
          )}
        </div>
        
        <div className="mt-auto">
          {editing ? (
            <input
              type={inputType || 'text'}
              autoFocus
              value={inputVal}
              onChange={handleChange}
              onBlur={() => setEditing(false)}
              className="text-[18px] font-bold text-[#1e293b] dark:text-white bg-transparent border-b-2 border-blue-500 outline-none w-full mb-2 leading-tight"
            />
          ) : (
            <p
              onClick={handleClick}
              className={clsx(
                "text-[28px] font-bold text-[#1e293b] dark:text-white leading-tight mb-2",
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
        if (score >= 20) return 'bg-rose-600 text-white';
        if (score >= 13) return 'bg-red-500 text-white';
        if (score >= 7) return 'bg-amber-500 text-slate-900';
        return 'bg-emerald-500 text-white';
    };


    return (
        <div className="flex flex-col items-center p-6">
            <div className="text-[11px] font-bold text-slate-400 mb-6">Likelihood vs impact heatmap</div>
            <div className="grid grid-cols-6 gap-2 w-full max-w-lg aspect-square text-[11px]">
                {/* Empty top-left */}
                <div className="flex items-center justify-center font-bold text-slate-400 border border-transparent">L \ I</div>
                {/* Impact Headers */}
                {[1, 2, 3, 4, 5].map(i => (
                    <div key={i} className="flex items-center justify-center font-bold text-slate-500 border border-transparent">I-{i}</div>
                ))}
                {/* Rows for Likelihood (5 down to 1) */}
                {[5, 4, 3, 2, 1].map((l, lIdx) => (
                    <React.Fragment key={l}>
                        <div className="flex items-center justify-center font-bold text-slate-500">L-{l}</div>
                        {[1, 2, 3, 4, 5].map((i, iIdx) => {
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
                                        "aspect-square flex flex-col items-center justify-center font-black rounded-sm transition-all shadow-sm border border-slate-100 dark:border-slate-800 relative group cursor-help",
                                        count > 0 ? getColor(l-1, i-1) : 'bg-slate-50 dark:bg-slate-800 text-slate-300 dark:text-slate-600 opacity-40'
                                    )}
                                >
                                    <span className="text-xl">{count}</span>
                                    {count > 0 ? (
                                        <div className="flex flex-col items-center leading-none mt-1">
                                            <span className="text-[9px] opacity-90">{avgScore} Score</span>
                                            <span className="text-[6px] opacity-70 mt-0.5">W: {avgWeight}</span>
                                        </div>
                                    ) : (
                                        <span className="text-[7px] opacity-80 mt-0.5">Score {l * i}</span>
                                    )}

                                    {/* Tooltip */}
                                    {count > 0 && (
                                        <div className={clsx(
                                            "absolute z-[100] left-1/2 -translate-x-1/2 hidden group-hover:block w-64 animate-fade-in",
                                            l >= 4 ? "top-full mt-0 pt-2" : "bottom-full mb-0 pb-2"
                                        )}>
                                            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-lg p-3 text-left pointer-events-auto">
                                                <div className="flex justify-between items-center mb-2 border-b border-slate-100 dark:border-slate-800 pb-1.5">
                                                    <span className="font-bold text-slate-400 text-[9px]">{count} risks at L-{l} I-{i}</span>
                                                    <span className="font-bold text-blue-600 text-[9px]">Base score: {l*i}</span>
                                                </div>
                                                <div className="space-y-2.5 max-h-48 overflow-y-auto pr-1 scrollbar-thin scrollbar-thumb-slate-200">
                                                    {cellRisks.map((risk, idx) => (
                                                        <div key={idx} className="flex flex-col gap-0.5 border-l-2 border-blue-500 pl-2">
                                                            <div className="text-[11px] font-black text-slate-900 dark:text-white leading-tight" title={risk.sub_risk_details.name}>
                                                                {risk.sub_risk_details.name}
                                                            </div>
                                                            <div className="flex items-baseline gap-2">
                                                                <span className="text-[12px] font-black text-blue-600">{Number(risk.risk_score).toFixed(1)}</span>
                                                                <span className="text-[10px] font-bold text-slate-400">Weightage {Number(risk.weightage).toFixed(2)}</span>
                                                            </div>
                                                        </div>
                                                    ))}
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
            <div className="flex gap-4 mt-6 text-[10px] font-bold">
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-emerald-500 rounded-sm"></div> Low (&lt; 2.0)</div>
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-amber-400 rounded-sm"></div> Medium (2.0 - 2.7)</div>
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-orange-500 rounded-sm"></div> High (2.8 - 3.4)</div>
                <div className="flex items-center gap-1.5"><div className="w-3 h-3 bg-rose-600 rounded-sm"></div> Critical (&gt;= 3.5)</div>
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
    const { id } = useParams();
    const [searchParams] = useSearchParams();
    const highlightRiskId = searchParams.get('highlight');
    const { canEditColumn, canEdit, canViewApprovals, canEditApprovals, canSystemApprove, canProjectApprove, getRiskAccess, getUserDepartmentId, getUserDepartmentIds, user } = useAuth();
    const { pushToast } = useToast();
    const [loading, setLoading] = useState(true);
    const [project, setProject] = useState(null);
    const [risks, setRisks] = useState([]);
    const [categories, setCategories] = useState([]);
    const [departments, setDepartments] = useState([]);
    const [pendingApprovals, setPendingApprovals] = useState([]);
    const [editingRisk, setEditingRisk] = useState(null);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [selectedApproval, setSelectedApproval] = useState(null);
    const [isEditingApproval, setIsEditingApproval] = useState(false);
    const [approvalEditPayload, setApprovalEditPayload] = useState({});
    const [riskFormData, setRiskFormData] = useState({});
    const [saving, setSaving] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [riskView, setRiskView] = useState('table');
    const [viewerUrl, setViewerUrl] = useState(null);
    const [showDetails, setShowDetails] = useState(false);
    const [showAssessment, setShowAssessment] = useState(false);
    const [sortConfig, setSortConfig] = useState({ key: null, direction: 'asc' });
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedMonth, setSelectedMonth] = useState('');

    const [rejectionModalOpen, setRejectionModalOpen] = useState(false);
    const [rejectionApprovalId, setRejectionApprovalId] = useState(null);
    const [rejectionReason, setRejectionReason] = useState('');

    const [approvalNoteModalOpen, setApprovalNoteModalOpen] = useState(false);
    const [approvalNoteApprovalId, setApprovalNoteApprovalId] = useState(null);
    const [approvalNoteOverrides, setApprovalNoteOverrides] = useState(null);
    const [approvalNote, setApprovalNote] = useState('');

    const handleSort = (key) => {
        const cycleKeys = ['likelihood', 'impact', 'weightage', 'score'];
        if (cycleKeys.includes(key)) {
            if (sortConfig.key !== key) {
                // First click: Highest Risk on top (descending)
                setSortConfig({ key, direction: 'desc' });
            } else if (sortConfig.direction === 'desc') {
                // Second click: Lowest Risk on top (ascending)
                setSortConfig({ key, direction: 'asc' });
            } else {
                // Third click: Default serial wise (unsorted)
                setSortConfig({ key: null, direction: 'asc' });
            }
        } else {
            let direction = 'asc';
            if (sortConfig.key === key && sortConfig.direction === 'asc') {
                direction = 'desc';
            }
            setSortConfig({ key, direction });
        }
    };

    const sortedRisks = React.useMemo(() => {
        let sortableRisks = [...risks];
        if (sortConfig.key !== null) {
            sortableRisks.sort((a, b) => {
                let aValue, bValue;

                switch (sortConfig.key) {
                    case 'category':
                        aValue = a.sub_risk_details?.category_name || '';
                        bValue = b.sub_risk_details?.category_name || '';
                        break;
                    case 'sub_risk':
                        aValue = a.sub_risk_details?.name || '';
                        bValue = b.sub_risk_details?.name || '';
                        break;
                    case 'owner':
                        aValue = a.owner_name || '';
                        bValue = b.owner_name || '';
                        break;
                    case 'score':
                        aValue = Number(a.proposed_metrics?.risk_score ?? a.risk_score);
                        bValue = Number(b.proposed_metrics?.risk_score ?? b.risk_score);
                        break;
                    case 'likelihood':
                        aValue = Number(a.proposed_metrics?.likelihood ?? a.likelihood);
                        bValue = Number(b.proposed_metrics?.likelihood ?? b.likelihood);
                        break;
                    case 'impact':
                        aValue = Number(a.proposed_metrics?.impact ?? a.impact);
                        bValue = Number(b.proposed_metrics?.impact ?? b.impact);
                        break;
                    case 'weightage':
                        aValue = Number(a.proposed_metrics?.weightage ?? a.weightage);
                        bValue = Number(b.proposed_metrics?.weightage ?? b.weightage);
                        break;
                    default:
                        aValue = a[sortConfig.key] || '';
                        bValue = b[sortConfig.key] || '';
                }

                if (aValue < bValue) {
                    return sortConfig.direction === 'asc' ? -1 : 1;
                }
                if (aValue > bValue) {
                    return sortConfig.direction === 'asc' ? 1 : -1;
                }
                return 0;
            });
        }
        return sortableRisks;
    }, [risks, sortConfig]);
    const [filters, setFilters] = useState({
        category: '',
        subRisk: '',
        description: '',
        likelihood: '',
        impact: '',
        weightage: '',
        score: '',
        owner: '',
        department: '',
        justification: '',
        existingControl: '',
        mitigationAction: '',
        trend: ''
    });
    const [visibleFilters, setVisibleFilters] = useState({
        category: false,
        likelihood: false,
        impact: false,
        weightage: false,
        owner: false,
        department: false,
        trend: false
    });
    const [editingCell, setEditingCell] = useState(null); // { riskId, field }
    const [approvalForm, setApprovalForm] = useState({ likelihood: 1, impact: 1, weightage: '1' });
    const canSeeSystemApprovals = canSystemApprove() || user?.user?.is_superuser;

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
        return String(proposed) !== String(current || '');
    };

    // A change to any of these fields warrants showing the admin the full row, not just the changed fields.
    const showFullRiskRow = isFieldEdited('existing_control') || isFieldEdited('justification') || isFieldEdited('mitigation_action');

    const riskAccess = getRiskAccess();
    const isProjectApprovalOnly = canProjectApprove() && !canSystemApprove();
    const isDeptLevel = riskAccess === 'department' || riskAccess === 'all_edit_own' || isProjectApprovalOnly;
    const userDepartmentIds = (getUserDepartmentIds() || []).map(String);
    const isOwnDepartmentRisk = (risk) => risk?.owner != null && userDepartmentIds.includes(String(risk.owner));
    // Whether the user can ever edit risks in this project at all (gates the Add button etc).
    const canEditRisks = !selectedMonth && (riskAccess === 'all' || riskAccess === 'department' || riskAccess === 'all_edit_own' || isProjectApprovalOnly);
    // Whether the user can edit this specific risk row. For 'department' and 'all_edit_own',
    // visibility includes cross-functional risks, but edits are restricted to risks owned
    // by the user's own department(s) -- cross-functional risks are view-only.
    const canEditRow = (risk) => canEditRisks && (
        (riskAccess !== 'department' && riskAccess !== 'all_edit_own') || isOwnDepartmentRisk(risk)
    );
    const canEditRiskDetails = !selectedMonth && canEditApprovals();
    const editCategory = categories.find((cat) => String(cat.id) === String(riskFormData.category_id));
    const editSubRisks = editCategory?.sub_risks || [];


    const fetchData = async (silent = false) => {
        if (!silent) setLoading(true);
        try {
            // Build the risk retrieval promise based on whether a historical month is selected
            const riskPromise = selectedMonth
                ? axios.get(`/api/projects/history/?project=${id}&month=${selectedMonth}&latest=true`)
                : axios.get(`/api/risks/?project=${id}`);

            const [projRes, riskRes, catRes, deptRes, approvalsRes] = await Promise.all([
                axios.get(`/api/projects/${id}/`),
                riskPromise,
                axios.get('/api/risk-categories/'),
                axios.get('/api/departments/'),
                canViewApprovals() && !selectedMonth // Don't fetch pending approvals for historical view
                    ? axios.get(`/api/risk-change-requests/?project=${id}&status=PENDING`)
                    : Promise.resolve({ data: [] })
            ]);

            setProject(projRes.data);
            setCategories(catRes.data);
            setDepartments(deptRes.data);
            
            const pendingRequests = approvalsRes.data || [];
            const visiblePendingRequests = canSeeSystemApprovals
                ? pendingRequests
                : pendingRequests.filter((request) => request.request_type !== 'CREATE');
            setPendingApprovals(visiblePendingRequests);
            
            const pendingCreateRisks = canSeeSystemApprovals && !selectedMonth ? pendingRequests
                .filter((request) => request.request_type === 'CREATE')
                .map(buildPendingCreateRisk)
                .filter(Boolean) : [];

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
                setRisks(mappedRisks);
            } else {
                setRisks([...riskRes.data, ...pendingCreateRisks]);
            }
            
            if (!silent) setLoading(false);
        } catch (err) {
            console.error("Failed to fetch project data", err);
            if (!silent) setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
        const interval = setInterval(() => fetchData(true), 30000);
        return () => clearInterval(interval);
    }, [id, selectedMonth]);

    useEffect(() => {
        if (loading || !highlightRiskId) return;
        const row = document.getElementById(`risk-row-${highlightRiskId}`);
        if (row) row.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, [loading, highlightRiskId, risks]);

    const handleEscalateRisk = async (riskId) => {
        if (!window.confirm("Escalate this risk to the department head now?")) return;
        try {
            await axios.post(`/api/risks/${riskId}/escalate/`);
            pushToast({ type: 'success', title: 'Escalated', message: 'Escalation email sent.' });
        } catch (err) {
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to escalate risk.' });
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
                    : user?.user?.is_superuser
                        ? 'Risk entry synced across all projects.'
                        : 'Risk entry added.'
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
        setSaving(true);
        try {
            const riskId = editingRisk ? editingRisk.id : (editingCell ? editingCell.riskId : null);
            if (!riskId) return;
            
            const payload = sanitizeRiskPayload({ ...riskFormData });
            delete payload.category_id;
            delete payload.sub_risk_name;
            delete payload.sub_risk;

            await axios.patch(`/api/risks/${riskId}/`, payload);
            pushToast({
                type: 'success',
                title: isDeptLevel ? 'Submitted' : 'Success',
                message: isDeptLevel
                    ? 'Change sent for admin approval.'
                    : user?.user?.is_superuser
                        ? 'Risk updated across all projects.'
                        : 'Risk updated successfully.'
            });
            setEditingRisk(null);
            setEditingCell(null);
            fetchData(true);
        } catch (err) {
            console.error('Failed to update risk:', err.response?.data || err.message);
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to update risk.' });
        } finally {
            setSaving(false);
        }
    };

    const handleInlineSave = async (risk, field, value) => {
        // Validation
        if (field === 'likelihood' || field === 'impact') {
            const val = parseInt(value);
            if (isNaN(val) || val < 1 || val > 5) {
                pushToast({ type: 'error', title: 'Validation Error', message: 'Value must be between 1 and 5' });
                return;
            }
        }

        const currentValue = (() => {
            const proposedValue = risk?.proposed_metrics?.[field];
            const currentFieldValue = risk?.[field];
            if (field === 'likelihood' || field === 'impact') {
                return Number(proposedValue ?? currentFieldValue ?? '');
            }
            return String(proposedValue ?? currentFieldValue ?? '');
        })();
        const nextValue = field === 'likelihood' || field === 'impact' ? Number(value) : String(value ?? '');

        if (currentValue === nextValue) {
            setEditingCell(null);
            return;
        }

        try {
            // Convert empty string to null for decimal fields (DRF rejects '' for DecimalField)
            const sanitizedValue = (field === 'financial_impact' && (value === '' || value === undefined)) ? null : value;
            await axios.patch(`/api/risks/${risk.id}/`, { [field]: sanitizedValue });
            pushToast({
                type: 'success',
                title: isDeptLevel ? 'Submitted' : 'Success',
                message: isDeptLevel ? 'Change sent for admin approval.' : 'Updated'
            });
            setEditingCell(null);
            fetchData(true);
        } catch (err) {
            console.error('Failed to update risk field:', err.response?.data || err.message);
            pushToast({ type: 'error', title: 'Error', message: err.response?.data?.detail || 'Failed to update' });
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
            pushToast({ type: 'error', title: 'Error', message: 'Failed to upload file.' });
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
            mitigation_delta_measure: '',
            mitigation_linked_to_bplan: false
        });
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
            owner_position: effectiveOwnerPosition || '',
            cross_function_departments: risk.cross_function_departments || [],
            financial_impact: effectiveFinancialImpact !== null && effectiveFinancialImpact !== undefined ? effectiveFinancialImpact : '',
            other_impact: effectiveOtherImpact || '',
            mitigation_threshold: effectiveMitigationThreshold !== null && effectiveMitigationThreshold !== undefined ? effectiveMitigationThreshold : '',
            mitigation_target: effectiveMitigationTarget !== null && effectiveMitigationTarget !== undefined ? effectiveMitigationTarget : '',
            mitigation_timeline: effectiveMitigationTimeline || '',
            mitigation_delta_measure: effectiveMitigationDelta !== null && effectiveMitigationDelta !== undefined ? effectiveMitigationDelta : '',
            mitigation_linked_to_bplan: effectiveLinkedToBplan ?? false
        });
        setShowDetails(false);
        setShowAssessment(false);
    };

    const openRiskEditFromCell = (risk) => {
        if (!canEditRow(risk)) return;
        openEditModal(risk);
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

    const handleStartApprovalEdit = () => {
        if (!selectedApproval) return;
        setApprovalEditPayload({ ...(selectedApproval.payload || {}) });
        setIsEditingApproval(true);
    };

    const handleCancelApprovalEdit = () => {
        setIsEditingApproval(false);
        setApprovalEditPayload({ ...(selectedApproval?.payload || {}) });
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

    const renderDepartmentNames = (risk) => {
        const names = [risk.owner_name, ...(risk.cross_function_department_names || [])].filter(Boolean);
        return [...new Set(names)];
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

    const getScoreBadge = (score) => {
        const s = Number(score);
        if (s >= 3.5) return "bg-rose-600 text-white border-rose-700 shadow-sm shadow-rose-200 dark:bg-rose-950/40 dark:text-rose-400 dark:border-rose-800";
        if (s >= 2.8) return "bg-orange-500 text-white border-orange-600 shadow-sm shadow-orange-200 dark:bg-orange-950/40 dark:text-orange-400 dark:border-orange-800";
        if (s >= 2.0) return "bg-amber-400 text-slate-900 border-amber-500 shadow-sm shadow-amber-100 dark:bg-amber-950/40 dark:text-amber-400 dark:border-amber-800";
        return "bg-emerald-500 text-white border-emerald-600 shadow-sm shadow-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-400 dark:border-emerald-800";
    };


    const getTrendIcon = (trend) => {
        switch (trend) {
            case 'up':
                return <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-red-600 bg-red-50 dark:bg-red-950/20 px-2 py-0.5 rounded border border-red-200 dark:border-red-800"><TrendingUp size={11} /> Increasing</span>;
            case 'down':
                return <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/20 px-2 py-0.5 rounded border border-emerald-200 dark:border-emerald-800"><TrendingDown size={11} /> Decreasing</span>;
            case 'new':
                return <span className="inline-flex items-center gap-1 text-[10px] font-bold text-blue-600 bg-blue-50 dark:bg-blue-950/20 px-2 py-0.5 rounded border border-blue-200 dark:border-blue-800">New</span>;
            case 'stable':
            default:
                return <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-amber-600 bg-amber-50 dark:bg-amber-950/20 px-2 py-0.5 rounded border border-amber-200 dark:border-amber-800"><Minus size={11} /> No Change</span>;
        }
    };

    if (loading) return <div className="p-8 space-y-4"><Skeleton className="h-10 w-1/4" /><Skeleton className="h-96" /></div>;
    if (!project) return <div className="p-8 text-center text-red-500">Project not found</div>;

    // Match dashboard: only likelihood > 2 entries count toward the score
    const scoredRisks = risks.filter(r => Number(r.likelihood) > 2);
    const avgRiskScore = scoredRisks.length > 0
        ? scoredRisks.reduce((acc, r) => acc + Number(r.risk_score), 0) / scoredRisks.length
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

    const getRisksByCategory = (catId) => {
        return risks.filter(r => {
            const matchesCategoryGroup = r.sub_risk_details.category === catId;
            if (!matchesCategoryGroup) return false;

            // Apply filters
            const matchesCategory = filters.category === '' || r.sub_risk_details.category_name?.toLowerCase().includes(filters.category.toLowerCase());
            const matchesL = filters.likelihood === '' || r.likelihood.toString() === filters.likelihood;
            const matchesI = filters.impact === '' || r.impact.toString() === filters.impact;
            const matchesW = filters.weightage === '' || r.weightage.toString().includes(filters.weightage);
            const departmentIds = [r.owner?.toString(), ...(r.cross_function_departments || []).map(String)].filter(Boolean);
            const matchesOwner = filters.owner === '' || r.owner?.toString() === filters.owner;
            const matchesDepartment = filters.department === '' || departmentIds.includes(filters.department);
            const matchesTrend = filters.trend === '' || r.trend === filters.trend;

            return matchesCategory && matchesL && matchesI && matchesW && matchesOwner && matchesDepartment && matchesTrend;
        });
    };

    return (
        <>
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
                    <SectionCard title="Pending Risk Approvals" className="border border-amber-200 bg-amber-50/40 shadow-sm rounded-md">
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
                                                <ShieldCheck size={16} className="text-amber-600 shrink-0" />
                                                <p className="text-[13px] font-black text-slate-900 dark:text-white truncate">
                                                    {approval.request_type === 'CREATE' ? 'New departmental risk' : 'Department risk change'}
                                                </p>
                                                <span className="rounded bg-amber-100 px-1.5 py-1 text-[10px] font-black text-amber-700 shrink-0">
                                                    {approval.requested_by_name}
                                                </span>
                                                <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-indigo-950/30 px-1.5 py-1 rounded shrink-0">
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
                                                        {approval.risk_entry_details?.sub_risk_details?.category_name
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
                                                        {approval.payload?.likelihood ?? approval.risk_entry_details?.likelihood ?? '-'}
                                                        {' / '}
                                                        {approval.payload?.impact ?? approval.risk_entry_details?.impact ?? '-'}
                                                        {' / '}
                                                        {approval.payload?.weightage ?? approval.risk_entry_details?.weightage ?? '-'}
                                                    </p>
                                                </div>
                                                <div>
                                                    <span className="text-slate-400 font-bold block">Score</span>
                                                    <p className="font-semibold text-slate-700 dark:text-slate-300">
                                                        {approval.payload?.risk_score ?? approval.risk_entry_details?.risk_score ?? '-'}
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
                                                        className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-3 py-2 text-[12px] font-bold text-white hover:bg-emerald-700 transition shadow-sm"
                                                    >
                                                        <Check size={14} /> Approve
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleApproval(approval.id, 'reject')}
                                                        className="inline-flex items-center gap-1 rounded-md bg-white px-3 py-2 text-[12px] font-bold text-slate-600 border border-slate-200 hover:bg-slate-50 transition shadow-sm"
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

                {/* Project Stats Banner */}
                {riskAccess === 'all' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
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
                            label="Assessment Date"
                            value={project.assessment_date ? new Date(project.assessment_date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : 'Pending'}
                            sub={project.is_assessment_acknowledged ? `Acknowledged${project.assessment_acknowledged_by_name ? ' by ' + project.assessment_acknowledged_by_name : ''}` : '5 business days prior'}
                            icon={AlertCircle}
                            theme="indigo"
                            editable={canSystemApprove()}
                            inputType="date"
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
                            onSave={async (val) => {
                                await axios.patch(`/api/projects/${id}/`, { next_review_date: val || null });
                                pushToast({ type: 'success', title: 'Updated', message: 'Next review date saved.' });
                                fetchData();
                            }}
                        />
                    </div>
                )}

                <SectionCard 
                    noPadding={true}
                    title={
                        <span className="flex items-center gap-2">
                            Risk Matrix Data
                            <span className="inline-flex items-center justify-center px-2 py-0.5 rounded-full text-[10px] font-black bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 leading-none">
                                {risks.length} {risks.length === 1 ? 'risk' : 'risks'}
                            </span>
                        </span>
                    }
                    rightNode={
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <div className="flex items-center gap-1.5 shrink-0">
                                <MonthPicker value={selectedMonth} onChange={setSelectedMonth} />
                            </div>
                            <input
                                type="text"
                                placeholder="Search risks..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="px-3 py-1.5 text-xs border border-slate-200 dark:border-slate-700 rounded-md bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 w-44"
                            />
                            <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-md shrink-0">
                                <button 
                                    onClick={() => setRiskView('table')}
                                    className={clsx("p-1 rounded-sm transition-all text-[10px] font-bold px-2", riskView === 'table' ? 'bg-white dark:bg-slate-700 shadow-sm text-blue-600 dark:text-blue-400' : 'text-slate-400')}
                                >
                                    Table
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
                    className="border border-slate-200 shadow-sm rounded-md !overflow-visible relative"
                >

                    {riskView === 'viz' ? (
                        <RiskHeatmap risks={risks} />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1400px] text-[12px] border-collapse">
                                <thead>
                                    <tr className="bg-slate-900 dark:bg-slate-950 text-white text-[11px]">
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-3 text-center font-bold text-[11px] w-10">#</th>
                                        <th 
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('category')}
                                        >
                                            <div className="flex items-center gap-1">
                                                <span>Category</span>
                                                {sortConfig.key === 'category' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <input
                                                type="text"
                                                value={filters.category}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, category: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('sub_risk')}
                                        >
                                            <div className="flex items-center gap-1">
                                                <span>Sub-risk</span>
                                                {sortConfig.key === 'sub_risk' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <input
                                                type="text"
                                                value={filters.subRisk}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, subRisk: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-64">
                                            Risk description
                                            <input
                                                type="text"
                                                value={filters.description}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, description: e.target.value }))}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-32"
                                        >
                                            <div className="flex items-center gap-1 cursor-pointer" onClick={() => handleSort('owner')}>
                                                <span>Owner</span>
                                                {sortConfig.key === 'owner' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <select
                                                value={filters.owner}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, owner: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All owners</option>
                                                {departments.map((d) => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-44">
                                            Cross-Department
                                            <select
                                                value={filters.department}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, department: e.target.value }))}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All departments</option>
                                                {departments.map((d) => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-16 cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('likelihood')}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                <span>L</span>
                                                {sortConfig.key === 'likelihood' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <select
                                                value={filters.likelihood}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, likelihood: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All</option>
                                                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                                            </select>
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-16 cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('impact')}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                <span>I</span>
                                                {sortConfig.key === 'impact' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <select
                                                value={filters.impact}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, impact: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All</option>
                                                {[1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n}</option>)}
                                            </select>
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-16 cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('weightage')}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                <span>W</span>
                                                {sortConfig.key === 'weightage' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <select
                                                value={filters.weightage}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, weightage: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All</option>
                                                <option value="0.75">0.75</option>
                                                <option value="1">1.0</option>
                                                <option value="1.25">1.25</option>
                                            </select>
                                        </th>
                                        <th
                                            className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-20 cursor-pointer hover:bg-slate-800 transition-colors"
                                            onClick={() => handleSort('score')}
                                        >
                                            <div className="flex items-center justify-center gap-1">
                                                <span>Score</span>
                                                {sortConfig.key === 'score' && (
                                                    sortConfig.direction === 'asc' ? <ChevronUp size={10} /> : <ChevronDown size={10} />
                                                )}
                                            </div>
                                            <input
                                                type="text"
                                                value={filters.score}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, score: e.target.value }))}
                                                onClick={(e) => e.stopPropagation()}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 text-center placeholder:text-slate-500"
                                            />
                                        </th>
                                        {/* ponytail: Intensity is derived from Score, not a stored field — filter it via Score above */}
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-24">Intensity</th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-48">
                                            Justification
                                            <input
                                                type="text"
                                                value={filters.justification}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, justification: e.target.value }))}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-48">
                                            Existing control
                                            <input
                                                type="text"
                                                value={filters.existingControl}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, existingControl: e.target.value }))}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-64">
                                            Mitigation action
                                            <input
                                                type="text"
                                                value={filters.mitigationAction}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, mitigationAction: e.target.value }))}
                                                placeholder="Filter..."
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 placeholder:text-slate-500"
                                            />
                                         </th>
                                         <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-48">
                                             Mitigation Metrics
                                        </th>
                                         <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-left font-bold text-[11px] w-56">
                                             Quantification of Impact
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-16">
                                            Trend
                                            <select
                                                value={filters.trend}
                                                onChange={(e) => setFilters((prev) => ({ ...prev, trend: e.target.value }))}
                                                className="mt-1 w-full rounded bg-slate-800 border border-slate-700 text-white text-[10px] font-normal py-0.5 px-1 cursor-pointer"
                                            >
                                                <option value="">All</option>
                                                <option value="up">Increasing</option>
                                                <option value="down">Decreasing</option>
                                                <option value="stable">No Change</option>
                                                <option value="new">New</option>
                                            </select>
                                        </th>
                                        <th className="sticky top-0 bg-slate-900 z-10 py-2 px-4 text-center font-bold text-[11px] w-20 pr-5">Actions</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {(() => {
                                        // 1. Filter all sorted risks using the search and filter criteria
                                        const filteredRisks = sortedRisks.filter(risk => {
                                            const matchesCategory = filters.category === '' || risk.sub_risk_details.category_name?.toLowerCase().includes(filters.category.toLowerCase());
                                            const matchesSubRisk = filters.subRisk === '' || (risk.sub_risk_details?.name || '').toLowerCase().includes(filters.subRisk.toLowerCase());
                                            const matchesDescription = filters.description === '' || (risk.description || '').toLowerCase().includes(filters.description.toLowerCase());
                                            const matchesL = filters.likelihood === '' || risk.likelihood.toString() === filters.likelihood;
                                            const matchesI = filters.impact === '' || risk.impact.toString() === filters.impact;
                                            const matchesW = filters.weightage === '' || risk.weightage.toString().includes(filters.weightage);
                                            const matchesScore = filters.score === '' || risk.risk_score?.toString().includes(filters.score);
                                            const departmentIds = [risk.owner?.toString(), ...(risk.cross_function_departments || []).map(String)].filter(Boolean);
                                            const matchesOwner = filters.owner === '' || risk.owner?.toString() === filters.owner;
                                            const matchesDepartment = filters.department === '' || departmentIds.includes(filters.department);
                                            const matchesJustification = filters.justification === '' || (risk.justification || '').toLowerCase().includes(filters.justification.toLowerCase());
                                            const matchesExistingControl = filters.existingControl === '' || (risk.existing_control || '').toLowerCase().includes(filters.existingControl.toLowerCase());
                                            const matchesMitigationAction = filters.mitigationAction === '' || (risk.mitigation_action || '').toLowerCase().includes(filters.mitigationAction.toLowerCase());
                                            const matchesTrend = filters.trend === '' || risk.trend === filters.trend;

                                            const matchesSearch = searchQuery === '' || (
                                                (risk.sub_risk_details?.category_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.sub_risk_details?.name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.description || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.owner_name || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.cross_function_department_names || []).some(dept => dept.toLowerCase().includes(searchQuery.toLowerCase())) ||
                                                (risk.justification || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.existing_control || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.mitigation_action || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
                                                (risk.other_impact || '').toLowerCase().includes(searchQuery.toLowerCase())
                                            );

                                            return matchesCategory && matchesSubRisk && matchesDescription && matchesL && matchesI && matchesW && matchesScore && matchesOwner && matchesDepartment && matchesJustification && matchesExistingControl && matchesMitigationAction && matchesTrend && matchesSearch;
                                        });

                                        // 2. Define groups based on whether a global sort is active
                                        let groups = [];
                                        if (sortConfig.key !== null) {
                                            // Globally sorted: render all risks as one single flat group
                                            groups = [{
                                                id: 'all-sorted',
                                                name: 'Sorted List',
                                                risks: filteredRisks
                                            }];
                                        } else {
                                            // Unsorted (default): group risks by category
                                            groups = categories.map(cat => ({
                                                id: cat.id,
                                                name: cat.name,
                                                risks: filteredRisks.filter(r => r.sub_risk_details.category === cat.id)
                                            })).filter(g => g.risks.length > 0);
                                        }

                                        let globalRowIdx = 0;
                                        return groups.map(group => {
                                            const groupRisks = group.risks;
                                            if (groupRisks.length === 0) return null;

                                            return (
                                                <React.Fragment key={group.id}>
                                                    {groupRisks.map((risk) => {
                                                        const currentRowIdx = globalRowIdx++;
                                                        const hasPendingApproval =
                                                            (risk.pending_change_count || 0) > 0 ||
                                                            (risk.proposed_metrics && Object.keys(risk.proposed_metrics).length > 0);
                                                        return (
                                                        <tr key={risk.id} id={`risk-row-${risk.id}`} className={clsx(
                                                            "hover:bg-blue-50/50 dark:hover:bg-blue-500/10 transition-all group border-b border-slate-50 dark:border-slate-800",
                                                            String(risk.id) === highlightRiskId
                                                                ? 'ring-2 ring-inset ring-blue-500 bg-blue-50/70 dark:bg-blue-500/10'
                                                                : hasPendingApproval
                                                                ? 'bg-amber-50/90 dark:bg-amber-950/20 border-l-4 border-l-amber-500 shadow-[inset_0_1px_0_rgba(245,158,11,0.1)] transition-all'
                                                                : currentRowIdx % 2 === 1 ? 'bg-slate-50 dark:bg-slate-800/40' : 'bg-white dark:bg-slate-900'
                                                        )}>
                                                            <td className="py-3 px-3 text-center font-bold text-[10px] text-slate-400 dark:text-slate-500 align-top w-10">
                                                                {currentRowIdx + 1}
                                                            </td>
                                                            <td className="py-3 px-4 font-bold text-[10px] text-slate-500 dark:text-slate-400 align-top">
                                                                {risk.sub_risk_details?.category_name || group.name}
                                                            </td>
                                                            <td className="py-3 px-4 font-bold text-slate-900 dark:text-slate-100 align-top">
                                                                <div className="flex flex-col gap-1.5">
                                                                    <span>{risk.sub_risk_details.name}</span>
                                                                    {hasPendingApproval && (
                                                                        <span className="inline-flex items-center gap-1 self-start rounded bg-amber-100/80 dark:bg-amber-950/50 px-2 py-0.5 text-[9px] font-black text-amber-800 dark:text-amber-400 border border-amber-300/40 dark:border-amber-500/20 animate-pulse">
                                                                            <AlertCircle size={10} className="shrink-0" /> Pending Approval
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-4 text-slate-600 dark:text-slate-400 leading-relaxed align-top">
                                                                {risk.description}
                                                            </td>
                                                            <td className="py-3 px-4 align-top">
                                                                <div className="flex items-center gap-2">
                                                                    <div className="h-6 w-6 rounded-sm bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-[11px] font-bold text-slate-500 dark:text-slate-400 shrink-0">
                                                                        {(risk.owner_name || 'U')[0]}
                                                                    </div>
                                                                    <div className="flex flex-col">
                                                                        <span className="font-bold text-slate-700 dark:text-slate-300 text-[12px] break-words">{risk.owner_name || '-'}</span>
                                                                        {risk.owner_position && (
                                                                            <span className="text-[10px] text-slate-400 font-semibold break-words">{risk.owner_position}</span>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            </td>
                                                            <td className="py-3 px-4 align-top">
                                                                <div className="flex flex-wrap gap-1.5">
                                                                    {renderDepartmentNames(risk).map((name) => (
                                                                        <span key={name} className="rounded bg-slate-100 px-2 py-1 text-[10px] font-black text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                                                            {name}
                                                                        </span>
                                                                    ))}
                                                                    {(risk.cross_function_department_names || []).length === 0 && (
                                                                        <span className="rounded bg-slate-100 px-2 py-1 text-[10px] font-black text-slate-400 dark:bg-slate-800 dark:text-slate-500">NA</span>
                                                                    )}
                                                                    {risk.pending_change_count > 0 && (
                                                                        <span className="rounded bg-amber-100 px-2 py-1 text-[10px] font-black text-amber-700">
                                                                            Pending
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </td>
                                                                    <td
                                                                        className={clsx(
                                                                            "py-3 px-4 text-center align-top font-bold transition-colors",
                                                                            canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                                        )}
                                                                        onClick={() => canEditRow(risk) && setEditingCell({ riskId: risk.id, field: 'likelihood' })}
                                                                    >
                                                                        {editingCell?.riskId === risk.id && editingCell?.field === 'likelihood' ? (
                                                                            <input 
                                                                                type="number" min="1" max="5" autoFocus 
                                                                                className="w-10 text-center bg-white dark:bg-slate-800 border border-blue-500 rounded-sm font-bold text-slate-900 dark:text-slate-100"
                                                                                defaultValue={risk.proposed_metrics?.likelihood ?? risk.likelihood}
                                                                                onBlur={(e) => handleInlineSave(risk, 'likelihood', e.target.value)}
                                                                                onKeyDown={(e) => e.key === 'Enter' && handleInlineSave(risk, 'likelihood', e.target.value)}
                                                                            />
                                                                        ) : (
                                                                            <span className={clsx(
                                                                                risk.proposed_metrics?.likelihood !== undefined && risk.proposed_metrics?.likelihood !== null
                                                                                    ? "text-amber-600 dark:text-amber-400 font-extrabold"
                                                                                    : "text-slate-900 dark:text-slate-100"
                                                                            )}>
                                                                                {risk.proposed_metrics?.likelihood ?? risk.likelihood}
                                                                            </span>
                                                                        )}
                                                                    </td>
                                                                    <td
                                                                        className={clsx(
                                                                            "py-3 px-4 text-center align-top font-bold transition-colors",
                                                                            canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                                        )}
                                                                        onClick={() => canEditRow(risk) && setEditingCell({ riskId: risk.id, field: 'impact' })}
                                                                    >
                                                                        {editingCell?.riskId === risk.id && editingCell?.field === 'impact' ? (
                                                                            <input 
                                                                                type="number" min="1" max="5" autoFocus 
                                                                                className="w-10 text-center bg-white dark:bg-slate-800 border border-blue-500 rounded-sm font-bold text-slate-900 dark:text-slate-100"
                                                                                defaultValue={risk.proposed_metrics?.impact ?? risk.impact}
                                                                                onBlur={(e) => handleInlineSave(risk, 'impact', e.target.value)}
                                                                                onKeyDown={(e) => e.key === 'Enter' && handleInlineSave(risk, 'impact', e.target.value)}
                                                                        />
                                                                    ) : (
                                                                        <span className={clsx(
                                                                            risk.proposed_metrics?.impact !== undefined && risk.proposed_metrics?.impact !== null
                                                                                ? "text-amber-600 dark:text-amber-400 font-extrabold"
                                                                                : "text-slate-900 dark:text-slate-100"
                                                                        )}>
                                                                            {risk.proposed_metrics?.impact ?? risk.impact}
                                                                        </span>
                                                                    )}
                                                                </td>
                                                                <td 
                                                                    className={clsx(
                                                                        "py-3 px-4 text-center align-top transition-colors",
                                                                        canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                                    )} 
                                                                    onClick={() => canEditRow(risk) && openRiskEditFromCell(risk)}
                                                                >
                                                                    <span className={clsx(
                                                                        risk.proposed_metrics?.weightage !== undefined && risk.proposed_metrics?.weightage !== null
                                                                            ? "text-amber-600 dark:text-amber-400 font-extrabold"
                                                                            : "text-slate-500 dark:text-slate-400 font-medium"
                                                                    )}>
                                                                        {risk.proposed_metrics?.weightage ?? risk.weightage}
                                                                    </span>
                                                                </td>
                                                                <td className="py-3 px-4 text-center align-top">
                                                                    <span className={clsx(
                                                                        "inline-block px-2 py-0.5 rounded-sm font-bold text-[11px] border",
                                                                        risk.proposed_metrics?.risk_score !== undefined && risk.proposed_metrics?.risk_score !== null
                                                                            ? "bg-amber-100 dark:bg-amber-950/30 text-amber-700 dark:text-amber-400 border-amber-300 dark:border-amber-500/30 font-extrabold animate-pulse"
                                                                            : getScoreBadge(risk.risk_score)
                                                                    )}>
                                                                        {Number(risk.proposed_metrics?.risk_score ?? risk.risk_score).toFixed(1)}
                                                                    </span>
                                                                </td>
                                                                <td className="py-3 px-4 text-center align-top">
                                                                    <div className={clsx(
                                                                        "h-2 w-full rounded-full mt-1.5",
                                                                        risk.proposed_metrics?.risk_score !== undefined && risk.proposed_metrics?.risk_score !== null
                                                                            ? "bg-amber-400 dark:bg-amber-500"
                                                                            : getScoreBadge(risk.risk_score).split('')[0]
                                                                    )} />
                                                                    <span className={clsx(
                                                                        "text-[9px] font-bold mt-1 block",
                                                                        risk.proposed_metrics?.risk_score !== undefined && risk.proposed_metrics?.risk_score !== null
                                                                            ? "text-amber-600 dark:text-amber-400"
                                                                            : "text-slate-400"
                                                                    )}>
                                                                        {risk.proposed_metrics?.risk_score !== undefined && risk.proposed_metrics?.risk_score !== null
                                                                            ? 'Proposed'
                                                                            : Number(risk.risk_score) >= 3.5 ? 'Critical' : Number(risk.risk_score) >= 2.8 ? 'High' : Number(risk.risk_score) >= 2.0 ? 'Medium' : 'Low'}
                                                                    </span>
                                                                </td>
                                                        <td className={clsx(
                                                            "py-3 px-4 text-[11px] leading-normal align-top italic relative group/just text-slate-500 dark:text-slate-400",
                                                            canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                        )} onClick={() => openRiskEditFromCell(risk)}>
                                                            <div className="flex flex-col gap-1">
                                                                {risk.proposed_metrics?.justification !== undefined ? (
                                                                    <div className="flex flex-col gap-1">
                                                                        <span className="font-bold text-amber-600 dark:text-amber-400">{risk.proposed_metrics.justification || '-'}</span>
                                                                        <span className="line-through text-[9px] opacity-70">{risk.justification || '-'}</span>
                                                                    </div>
                                                                ) : (
                                                                    <span>{risk.justification || '-'}</span>
                                                                )}
                                                                {risk.previous_justification && (
                                                                    <div className="mt-1 p-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded text-[9px] text-slate-400">
                                                                        <span className="font-bold text-[8px] block mb-0.5">Prev Month:</span>
                                                                        {risk.previous_justification}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td
                                                            className={clsx(
                                                                "py-3 px-4 text-slate-500 dark:text-slate-400 text-[11px] leading-normal align-top",
                                                                canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                            )}
                                                            onClick={() => openRiskEditFromCell(risk)}
                                                        >
                                                            {risk.proposed_metrics?.existing_control !== undefined ? (
                                                                <div className="flex flex-col gap-1">
                                                                    <span className="font-bold text-amber-600 dark:text-amber-400">{risk.proposed_metrics.existing_control || '-'}</span>
                                                                    <span className="line-through text-[9px] opacity-70">{risk.existing_control || '-'}</span>
                                                                </div>
                                                            ) : (
                                                                <span>{risk.existing_control || '-'}</span>
                                                            )}
                                                        </td>
                                                        <td
                                                            className={clsx(
                                                                "py-3 px-4 align-top",
                                                                canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                            )}
                                                            onClick={() => openRiskEditFromCell(risk)}
                                                        >
                                                            <div className="flex flex-col gap-1">
                                                                {risk.proposed_metrics?.mitigation_action !== undefined ? (
                                                                    <>
                                                                        <span className="text-amber-600 dark:text-amber-400 font-bold leading-relaxed block">{risk.proposed_metrics.mitigation_action || '-'}</span>
                                                                        <span className="text-slate-400/50 dark:text-slate-500/50 line-through text-[10px] leading-relaxed block">{risk.mitigation_action || '-'}</span>
                                                                    </>
                                                                ) : (
                                                                    <span className="text-slate-600 dark:text-slate-400 font-bold leading-relaxed block">{risk.mitigation_action || '-'}</span>
                                                                )}
                                                                {risk.previous_mitigation && (
                                                                    <div className="mt-1 p-1 bg-slate-50 dark:bg-slate-800/50 border border-slate-100 dark:border-slate-800 rounded text-[9px] text-slate-400 font-normal">
                                                                        <span className="font-bold text-[8px] block mb-0.5">Prev Month:</span>
                                                                        {risk.previous_mitigation}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td
                                                            className={clsx(
                                                                "py-3 px-4 align-top text-[10px] leading-relaxed",
                                                                canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                            )}
                                                            onClick={() => openRiskEditFromCell(risk)}
                                                        >
                                                            {(() => {
                                                                const parts = [];
                                                                if (risk.mitigation_threshold !== null && risk.mitigation_threshold !== undefined) parts.push(`Threshold: ${risk.mitigation_threshold}`);
                                                                if (risk.mitigation_target !== null && risk.mitigation_target !== undefined) parts.push(`Target: ${risk.mitigation_target}`);
                                                                if (risk.mitigation_timeline) parts.push(`By: ${new Date(risk.mitigation_timeline).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}`);
                                                                if (risk.mitigation_delta_measure !== null && risk.mitigation_delta_measure !== undefined) parts.push(`Δ: ${risk.mitigation_delta_measure}%`);
                                                                return (
                                                                    <div className="flex flex-col gap-1">
                                                                        <span className="text-slate-600 dark:text-slate-400 font-bold">{parts.length > 0 ? parts.join(' · ') : '-'}</span>
                                                                        {risk.mitigation_linked_to_bplan && (
                                                                            <span className="inline-flex items-center gap-1 self-start rounded bg-emerald-50 dark:bg-emerald-950/30 px-1.5 py-0.5 text-[9px] font-black text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                                                                Linked to B-Plan
                                                                            </span>
                                                                        )}
                                                                    </div>
                                                                );
                                                            })()}
                                                        </td>
                                                         <td
                                                             className={clsx(
                                                                 "py-3 px-4 align-top text-[11px] leading-normal",
                                                                 canEditRow(risk) && "cursor-pointer hover:bg-blue-100/50 dark:hover:bg-blue-500/20"
                                                             )}
                                                             onClick={() => openRiskEditFromCell(risk)}
                                                         >
                                                             <div className="flex flex-col gap-1">
                                                                 {/* Financial Impact */}
                                                                 {risk.proposed_metrics?.financial_impact !== undefined ? (
                                                                     <div className="flex flex-col">
                                                                         {risk.proposed_metrics.financial_impact !== null && (
                                                                             <span className="font-extrabold text-amber-600 dark:text-amber-400">Proposed: INR {risk.proposed_metrics.financial_impact} Cr</span>
                                                                         )}
                                                                         {risk.financial_impact !== null && risk.financial_impact !== undefined && (
                                                                             <span className="text-[10px] text-slate-400 line-through">Current: INR {risk.financial_impact} Cr</span>
                                                                         )}
                                                                     </div>
                                                                 ) : (
                                                                     risk.financial_impact !== null && risk.financial_impact !== undefined ? (
                                                                         <span className="font-extrabold text-slate-700 dark:text-slate-300">INR {risk.financial_impact} Cr</span>
                                                                     ) : null
                                                                 )}

                                                                 {/* Other Impact */}
                                                                 {risk.proposed_metrics?.other_impact !== undefined ? (
                                                                     <div className="flex flex-col">
                                                                         <p className="font-bold text-amber-600 dark:text-amber-400 italic">Proposed: {risk.proposed_metrics.other_impact || 'Empty'}</p>
                                                                         {risk.other_impact && (
                                                                             <p className="text-[10px] text-slate-400 line-through italic">Current: {risk.other_impact}</p>
                                                                         )}
                                                                     </div>
                                                                 ) : (
                                                                     risk.other_impact ? (
                                                                         <p className="text-slate-500 dark:text-slate-400 italic font-medium">{risk.other_impact}</p>
                                                                     ) : null
                                                                 )}

                                                                 {!risk.financial_impact && !risk.other_impact && 
                                                                  risk.proposed_metrics?.financial_impact === undefined && 
                                                                  risk.proposed_metrics?.other_impact === undefined && (
                                                                     <span className="text-slate-400">-</span>
                                                                 )}
                                                             </div>
                                                         </td>
                                                        <td className="py-3 px-4 text-center align-top">
                                                            {getTrendIcon(risk.trend)}
                                                        </td>
                                                        <td className="py-3 px-4 text-center align-top pr-5">
                                                            <div className="flex items-center justify-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                                {canEditRow(risk) && (
                                                                    <button
                                                                        onClick={() => openEditModal(risk)}
                                                                        className="p-1 text-slate-400 hover:text-blue-600 transition"
                                                                    >
                                                                        <Edit2 size={14} />
                                                                    </button>
                                                                )}
                                                                {canEditApprovals() && (
                                                                    <button
                                                                        onClick={() => handleEscalateRisk(risk.id)}
                                                                        className="p-1 text-slate-400 hover:text-amber-600 transition"
                                                                        title="Escalate to department head"
                                                                    >
                                                                        <AlertTriangle size={14} />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                )})}
                                                </React.Fragment>
                                            );
                                        });
                                    })()}
                                </tbody>
                            </table>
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
                                            <input type="file" className="hidden" onChange={handleFileUpload} disabled={uploading} />
                                        </label>
                                    }
                                    className="border border-slate-200 shadow-sm rounded-md"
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

            {/* Modals moved outside to prevent transform conflicts */}
            {(editingRisk || isAddModalOpen) && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-in">
                        <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">{editingRisk ? 'Update Risk Entry' : 'New Risk Entry'}</h2>
                            </div>
                            <button onClick={() => { setEditingRisk(null); setIsAddModalOpen(false); }} className="p-1.5 hover:bg-white dark:hover:bg-slate-800 rounded-sm transition shadow-sm text-slate-500 dark:text-slate-400"><X size={18} /></button>
                        </div>
                        <form onSubmit={editingRisk ? handleRiskSave : handleAddRisk} className="flex flex-col flex-1 overflow-hidden">
                            <div className="px-8 py-6 overflow-y-auto space-y-6 flex-1">
                                {/* Department-level users editing: show restricted banner */}
                                {isDeptLevel && editingRisk && (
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
                                                                <label className="field-label">Category</label>
                                                                <select
                                                                    className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                    required
                                                                    value={riskFormData.category_id}
                                                                    onChange={e => setRiskFormData({...riskFormData, category_id: e.target.value})}
                                                                    disabled={false}
                                                                >
                                                                    <option value="">-- Choose Category --</option>
                                                                    {categories.map(cat => (
                                                                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                                                                    ))}
                                                                </select>
                                                            </div>
                                                            <div>
                                                                <label className="field-label">Sub-Risk</label>
                                                                <input
                                                                    type="text"
                                                                    className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                    required
                                                                    placeholder="e.g. Regulatory Change"
                                                                    value={riskFormData.sub_risk_name}
                                                                    onChange={e => setRiskFormData({...riskFormData, sub_risk_name: e.target.value})}
                                                                    disabled={false}
                                                                />
                                                            </div>
                                                            <div className="col-span-2">
                                                                <label className="field-label">Risk Description</label>
                                                                <textarea
                                                                    className="field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500"
                                                                    rows={3}
                                                                    value={riskFormData.description}
                                                                    onChange={e => setRiskFormData({...riskFormData, description: e.target.value})}
                                                                    placeholder="Detailed description of the risk event..."
                                                                    disabled={false}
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
                                            <label className="field-label">Owner / Department</label>
                                            <select
                                                className={clsx(
                                                    "field-input disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500",
                                                    editingRisk?.proposed_metrics?.owner !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                )}
                                                disabled={isDeptLevel && !editingRisk}
                                                value={riskFormData.owner || ''}
                                                onChange={e => {
                                                    const newOwner = e.target.value;
                                                    // If the new owner is already in cross-function, remove it from there
                                                    const existingCross = (riskFormData.cross_function_departments || []).map(String);
                                                    setRiskFormData({
                                                        ...riskFormData, 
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
                                        </div>
                                        <div>
                                            <label className="field-label">Cross Function Dependency</label>
                                            <select
                                                className={clsx(
                                                    "field-input",
                                                    editingRisk?.proposed_metrics?.cross_function_departments !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                )}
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
                                                    return (
                                                        <button
                                                            key={deptId}
                                                            type="button"
                                                            onClick={() => setRiskFormData({
                                                                ...riskFormData,
                                                                cross_function_departments: (riskFormData.cross_function_departments || []).filter(id => String(id) !== String(deptId))
                                                            })}
                                                            className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                                                            title="Remove department"
                                                        >
                                                            {dept?.name || `Dept #${deptId}`} <span className="text-slate-400">x</span>
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                                                        {!(isDeptLevel && !editingRisk) && (
                                        <div className="grid grid-cols-[1fr_1fr_1.8fr] gap-x-4 gap-y-1">
                                            <label className="field-label mb-0">Likelihood (1-5)</label>
                                            <label className="field-label mb-0">Impact (1-5)</label>
                                            <label className="field-label mb-0">Weightage</label>

                                            <input
                                                type="number"
                                                min="1"
                                                max="5"
                                                className={clsx(
                                                    "field-input text-center font-bold",
                                                    editingRisk?.proposed_metrics?.likelihood !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                )}
                                                value={riskFormData.likelihood}
                                                onChange={e => setRiskFormData({...riskFormData, likelihood: e.target.value})}
                                            />
                                            <input
                                                type="number"
                                                min="1"
                                                max="5"
                                                className={clsx(
                                                    "field-input text-center font-bold",
                                                    editingRisk?.proposed_metrics?.impact !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                )}
                                                value={riskFormData.impact}
                                                onChange={e => setRiskFormData({...riskFormData, impact: e.target.value})}
                                            />
                                            <select 
                                                className={clsx(
                                                    "field-input font-bold disabled:bg-slate-50 dark:disabled:bg-slate-800 disabled:text-slate-500",
                                                    editingRisk?.proposed_metrics?.weightage !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                )}
                                                value={riskFormData.weightage}
                                                onChange={e => setRiskFormData({...riskFormData, weightage: e.target.value})}
                                                disabled={!canEditRiskDetails}
                                            >
                                                <option value="0.75">0.75 (Low)</option>
                                                <option value="1">1.0 (Standard)</option>
                                                <option value="1.25">1.25 (High)</option>
                                            </select>
                                        </div>
                                    )}
                                </div>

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
                                                    <label className="field-label">Justification / Current Assessment</label>
                                                    <textarea 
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

                                <div>
                                    <h4 className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 mb-3">Quantification of Impact</h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-900/30 p-4 border border-slate-100 dark:border-slate-800 rounded-lg">
                                            <div>
                                                <label className="field-label">Quantum of Risk (VaR / PBT Impact, INR Cr)</label>
                                                <input
                                                    type="number" step="0.01" min="0"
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

                                    <div>
                                        <h4 className="text-[11px] font-extrabold text-slate-400 dark:text-slate-500 mb-3">Mitigation Measurability (apply whichever approach fits)</h4>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-slate-50/50 dark:bg-slate-900/30 p-4 border border-slate-100 dark:border-slate-800 rounded-lg">
                                            <div>
                                                <label className="field-label">Threshold</label>
                                                <input
                                                    type="number" step="0.01"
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
                                                    className={clsx(
                                                        "field-input",
                                                        editingRisk?.proposed_metrics?.mitigation_timeline !== undefined && "border-amber-300 dark:border-amber-700 focus:border-amber-500 focus:ring-amber-500/10"
                                                    )}
                                                    value={riskFormData.mitigation_timeline || ''}
                                                    onChange={e => setRiskFormData({...riskFormData, mitigation_timeline: e.target.value})}
                                                />
                                            </div>
                                            <div>
                                                <label className="field-label">% Delta (expected/achieved change)</label>
                                                <input
                                                    type="number" step="0.01"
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
                                                        className="h-4 w-4 rounded border-slate-300 dark:border-slate-700"
                                                        checked={!!riskFormData.mitigation_linked_to_bplan}
                                                        onChange={e => setRiskFormData({...riskFormData, mitigation_linked_to_bplan: e.target.checked})}
                                                    />
                                                    <span className="field-label mb-0">Linked to overall B-Plan</span>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                                </div>

                            {/* Sticky Footer */}
                            <div className="flex gap-4 p-6 border-t border-slate-100 dark:border-slate-800 bg-slate-50/30 dark:bg-slate-800/20 shrink-0">
                                <button type="button" onClick={() => { setEditingRisk(null); setIsAddModalOpen(false); }} className="btn-secondary flex-1 py-3">Cancel</button>
                                <button type="submit" disabled={saving} className="btn-primary flex-1 py-3 shadow-blue-600/20 flex items-center justify-center gap-2">
                                    {saving ? <div className="h-4 w-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> : (editingRisk ? <Save size={18} /> : <Plus size={18} />)}
                                    {saving ? 'Processing...' : (editingRisk ? 'Update Entry' : 'Create Entry')}
                                </button>
                            </div>
                        </form>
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
                                    className="p-2 hover:bg-slate-100 rounded-md transition"
                                >
                                    <X size={20} />
                                </button>
                            </div>
                        </div>
                        <div className="flex-1 bg-slate-100 p-2">
                            <iframe 
                                src={`${viewerUrl}#toolbar=1&navpanes=0&scrollbar=1`}
                                className="w-full h-full rounded border border-slate-200 bg-white"
                                title="PDF Viewer"
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* Premium details preview modal for approval requests */}
            {selectedApproval && (
                <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md animate-fade-in">
                    <div className="w-full max-w-2xl bg-white dark:bg-slate-900 rounded-md shadow-xl overflow-hidden flex flex-col max-h-[90vh] animate-slide-in border border-slate-200 dark:border-slate-800">
                        <div className="py-4 px-6 border-b border-slate-100 dark:border-slate-800 flex justify-between items-center bg-slate-50/50 dark:bg-slate-800/50">
                            <div>
                                <h2 className="text-lg font-bold text-slate-900 dark:text-white">
                                    {selectedApproval.risk_entry_details?.sub_risk_details?.name || selectedApproval.payload?.sub_risk_name || 'Risk Details'}
                                </h2>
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
                        
                        <div className="p-6 overflow-y-auto space-y-6">
                            {/* Reusable Editable Risk Metrics Section */}
                            <div className="bg-slate-50 dark:bg-slate-800/40 p-4 rounded-lg border border-slate-100 dark:border-slate-800 space-y-4">
                                <h3 className="text-xs font-bold text-slate-400">Risk Metrics (L, I, W, Score)</h3>
                                <div className="grid grid-cols-4 gap-4">
                                    <div>
                                        <label className="text-[10px] font-bold text-slate-400 block mb-1">Likelihood</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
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
                                        <label className="text-[10px] font-bold text-slate-400 block mb-1">Impact</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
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
                                        <label className="text-[10px] font-bold text-slate-400 block mb-1">Weightage</label>
                                        <select 
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1.5 text-xs font-bold text-slate-800 dark:text-slate-200"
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
                                        <label className="text-[10px] font-bold text-slate-400 block mb-1">Calculated Score</label>
                                        <div className="flex flex-col">
                                            <span className={clsx(
                                                "inline-block px-2.5 py-1.5 rounded-sm font-bold text-[12px] border mt-0.5 w-max",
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
                                <div className="space-y-4">
                                    {/* Sub-risk and category */}
                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block">Category</span>
                                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                {getCategoryNameBySubRisk(selectedApproval.payload.sub_risk) || getCategoryNameBySubRisk(selectedApproval.payload.sub_risk_id) || '-'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block">Sub-Risk</span>
                                            <span className="text-sm font-semibold text-slate-800 dark:text-slate-200">
                                                {getSubRiskName(selectedApproval.payload.sub_risk) || selectedApproval.payload.sub_risk_name}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Description */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-bold text-slate-400 block mb-1">Risk Description</span>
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
                                    <div className="grid grid-cols-1 gap-4 border-t border-slate-100 dark:border-slate-800 pt-3 md:grid-cols-2">
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block">Owner Department</span>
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
                                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-2 py-1 rounded inline-block mt-1">
                                                    {getDeptName(selectedApproval.payload.owner)}
                                                </span>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block">Cross-Function Departments</span>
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
                                                            <span key={id} className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                                                {getDeptName(id)}
                                                            </span>
                                                        ))
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Qualitative controls */}
                                    <div className="space-y-3 border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block mb-1">Justification</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.justification || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, justification: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-bold bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.justification || '-'}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block mb-1">Existing Controls</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.existing_control || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, existing_control: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-bold bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.existing_control || '-'}
                                                </div>
                                            )}
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-bold text-slate-400 block mb-1">Mitigation Action</span>
                                            {isEditingApproval ? (
                                                <textarea
                                                    className="w-full text-xs p-2.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                    rows={2}
                                                    value={approvalEditPayload.mitigation_action || ''}
                                                    onChange={e => setApprovalEditPayload({ ...approvalEditPayload, mitigation_action: e.target.value })}
                                                />
                                            ) : (
                                                <div className="text-xs text-amber-800 dark:text-amber-300 font-bold bg-amber-50/40 dark:bg-amber-950/10 p-2.5 rounded leading-normal border border-amber-100/30">
                                                    {selectedApproval.payload.mitigation_action || '-'}
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {/* Quantification of Impact */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-bold text-slate-400 block mb-2">Quantification of Impact</span>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-amber-50/20 dark:bg-amber-950/10 p-3 rounded-lg border border-amber-100/20 dark:border-amber-900/30">
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Quantum of Risk (VaR / PBT Impact, INR Cr)</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01" min="0"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500 font-bold"
                                                        value={approvalEditPayload.financial_impact !== undefined && approvalEditPayload.financial_impact !== null ? approvalEditPayload.financial_impact : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, financial_impact: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">
                                                        {selectedApproval.payload.financial_impact !== undefined && selectedApproval.payload.financial_impact !== null && selectedApproval.payload.financial_impact !== '' ? `INR ${selectedApproval.payload.financial_impact} Cr` : '-'}
                                                    </span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Other Subjective Impact</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="text"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.other_impact || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, other_impact: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-350 italic">
                                                        {selectedApproval.payload.other_impact || '-'}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Mitigation Measurability */}
                                    <div className="border-t border-slate-100 dark:border-slate-800 pt-3">
                                        <span className="text-[10px] font-bold text-slate-400 block mb-2">Mitigation Measurability</span>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-amber-50/20 dark:bg-amber-950/10 p-3 rounded-lg border border-amber-100/20 dark:border-amber-900/30">
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Threshold</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_threshold !== undefined && approvalEditPayload.mitigation_threshold !== null ? approvalEditPayload.mitigation_threshold : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_threshold: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_threshold ?? '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Target</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_target !== undefined && approvalEditPayload.mitigation_target !== null ? approvalEditPayload.mitigation_target : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_target: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_target ?? '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Timeline</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="date"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_timeline || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_timeline: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_timeline || '-'}</span>
                                                )}
                                            </div>
                                            <div>
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">% Delta</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="number" step="0.01"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.mitigation_delta_measure !== undefined && approvalEditPayload.mitigation_delta_measure !== null ? approvalEditPayload.mitigation_delta_measure : ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_delta_measure: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{selectedApproval.payload.mitigation_delta_measure ?? '-'}</span>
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
                                                    <span className="text-[10px] font-bold text-slate-400">Linked to overall B-Plan</span>
                                                </label>
                                            </div>
                                            <div className="md:col-span-2">
                                                <span className="text-[10px] font-bold text-slate-400 block mb-1">Owner Position</span>
                                                {isEditingApproval ? (
                                                    <input
                                                        type="text"
                                                        className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                        value={approvalEditPayload.owner_position || ''}
                                                        onChange={e => setApprovalEditPayload({...approvalEditPayload, owner_position: e.target.value})}
                                                    />
                                                ) : (
                                                    <span className="text-xs font-bold text-amber-800 dark:text-amber-300">{selectedApproval.payload.owner_position || '-'}</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div className="flex items-center gap-2 p-3 bg-indigo-50 dark:bg-indigo-950/20 border border-indigo-200 dark:border-indigo-800/40 rounded-lg text-xs text-indigo-800 dark:text-indigo-300">
                                        <AlertCircle size={14} className="shrink-0" />
                                        <span>{showFullRiskRow ? 'A control, justification or mitigation change was requested — showing the full row for context:' : 'Showing requested modifications compared to current values:'}</span>
                                    </div>

                                    <div className="space-y-4">
                                        {(isFieldEdited('description') || showFullRiskRow) && (
                                            <div className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-400">
                                                    Risk Description
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-slate-700 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.description || <span className="italic opacity-50">Empty</span>}</p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.description || ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, description: e.target.value })}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.description || <span className="italic opacity-50">Empty</span>}</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Owner / Department comparison */}
                                        {(isFieldEdited('owner') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Owner / Department
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">{getDeptName(selectedApproval.risk_entry_details?.owner)}</p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <select
                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1 text-xs text-slate-800 dark:text-slate-200"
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
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{getDeptName(selectedApproval.payload.owner)}</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Cross-function Departments comparison */}
                                        {(isFieldEdited('cross_function_departments') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Cross Function Departments
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <div className="flex flex-wrap gap-1 mt-1">
                                                            {(selectedApproval.risk_entry_details?.cross_function_departments || []).length === 0 ? (
                                                                <span className="text-xs text-slate-400 italic">None</span>
                                                            ) : (
                                                                selectedApproval.risk_entry_details.cross_function_departments.map(id => (
                                                                    <span key={id} className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                                                        {getDeptName(id)}
                                                                    </span>
                                                                ))
                                                            )}
                                                        </div>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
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
                                                                {(selectedApproval.payload.cross_function_departments || []).length === 0 ? (
                                                                    <span className="text-xs text-slate-400 italic">None</span>
                                                                ) : (
                                                                    selectedApproval.payload.cross_function_departments.map(id => (
                                                                        <span key={id} className="text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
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
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Justification
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <div className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.justification || <span className="italic opacity-50">Empty</span>}</div>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.justification || ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, justification: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.justification || <span className="italic opacity-50">Empty</span>}</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Existing Controls comparison */}
                                        {(isFieldEdited('existing_control') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Existing Controls
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <div className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.existing_control || <span className="italic opacity-50">Empty</span>}</div>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                rows={2}
                                                                value={approvalEditPayload.existing_control || ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, existing_control: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.existing_control || <span className="italic opacity-50">Empty</span>}</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Mitigation Action comparison */}
                                        {(isFieldEdited('mitigation_action') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Mitigation Action
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <div className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.mitigation_action || <span className="italic opacity-50">Empty</span>}</div>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <textarea
                                                                className="w-full text-xs p-1.5 border border-amber-200 dark:border-amber-900/50 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-amber-500"
                                                                rows={2}
                                                                value={approvalEditPayload.mitigation_action || ''}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, mitigation_action: e.target.value })}
                                                            />
                                                        ) : (
                                                            <div className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.mitigation_action || <span className="italic opacity-50">Empty</span>}</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Trend comparison */}
                                        {(isFieldEdited('trend') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Trend
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <div className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.trend || 'new'}</div>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <select
                                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded p-1 text-xs text-slate-800 dark:text-slate-200"
                                                                value={approvalEditPayload.trend || 'new'}
                                                                onChange={e => setApprovalEditPayload({ ...approvalEditPayload, trend: e.target.value })}
                                                            >
                                                                <option value="new">New</option>
                                                                <option value="stable">Stable</option>
                                                                <option value="improving">Improving</option>
                                                                <option value="deteriorating">Deteriorating</option>
                                                            </select>
                                                        ) : (
                                                            <div className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.trend || 'new'}</div>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Financial Impact comparison */}
                                        {(isFieldEdited('financial_impact') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Quantum of Risk (VaR / PBT Impact, INR Cr)
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">
                                                            {selectedApproval.risk_entry_details?.financial_impact !== undefined && selectedApproval.risk_entry_details?.financial_impact !== null && selectedApproval.risk_entry_details?.financial_impact !== '' ? `INR ${selectedApproval.risk_entry_details.financial_impact} Cr` : <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input 
                                                                type="number" step="0.01" min="0"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold" 
                                                                value={approvalEditPayload.financial_impact !== undefined && approvalEditPayload.financial_impact !== null ? approvalEditPayload.financial_impact : ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, financial_impact: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">
                                                                {selectedApproval.payload.financial_impact !== undefined && selectedApproval.payload.financial_impact !== null && selectedApproval.payload.financial_impact !== '' ? `INR ${selectedApproval.payload.financial_impact} Cr` : <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {/* Other Subjective Impact comparison */}
                                        {(isFieldEdited('other_impact') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Other Subjective Impact
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">
                                                            {selectedApproval.risk_entry_details?.other_impact || <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                        {isEditingApproval ? (
                                                            <input
                                                                type="text"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                value={approvalEditPayload.other_impact || ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, other_impact: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">
                                                                {selectedApproval.payload.other_impact || <span className="italic opacity-50">Empty</span>}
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
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    {label}
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">
                                                            {selectedApproval.risk_entry_details?.[field] ?? <span className="italic opacity-50">Empty</span>}
                                                        </p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type={type} step={type === 'number' ? '0.01' : undefined}
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500 font-bold"
                                                                value={approvalEditPayload[field] !== undefined && approvalEditPayload[field] !== null ? approvalEditPayload[field] : ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, [field]: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">
                                                                {selectedApproval.payload[field] ?? <span className="italic opacity-50">Empty</span>}
                                                            </p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        ))}

                                        {(isFieldEdited('mitigation_linked_to_bplan') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Linked to overall B-Plan
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.mitigation_linked_to_bplan ? 'Yes' : 'No'}</p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type="checkbox"
                                                                className="h-4 w-4 rounded border-slate-300 dark:border-slate-700"
                                                                checked={!!approvalEditPayload.mitigation_linked_to_bplan}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, mitigation_linked_to_bplan: e.target.checked})}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.mitigation_linked_to_bplan ? 'Yes' : 'No'}</p>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        )}

                                        {(isFieldEdited('owner_position') || showFullRiskRow) && (
                                            <div className="border border-slate-100 dark:border-slate-800 rounded-lg overflow-hidden">
                                                <div className="bg-slate-50 dark:bg-slate-800 px-3 py-1.5 border-b border-slate-100 dark:border-slate-800 text-[10px] font-bold text-slate-400">
                                                    Owner Position
                                                </div>
                                                <div className="grid grid-cols-2 divide-x divide-slate-100 dark:divide-slate-800 text-xs">
                                                    <div className="p-3 bg-slate-50/50 dark:bg-slate-900/30">
                                                        <span className="text-[9px] font-bold text-slate-400 block mb-1">Current</span>
                                                        <p className="text-slate-500 line-through leading-relaxed">{selectedApproval.risk_entry_details?.owner_position || <span className="italic opacity-50">Empty</span>}</p>
                                                    </div>
                                                    <div className="p-3 bg-amber-50/20 dark:bg-amber-950/10">
                                                        <span className="text-[9px] font-bold text-amber-600 dark:text-amber-400 block mb-1">Proposed</span>
                                                        {isEditingApproval ? (
                                                            <input
                                                                type="text"
                                                                className="w-full text-xs p-1.5 border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900 text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                                                                value={approvalEditPayload.owner_position || ''}
                                                                onChange={e => setApprovalEditPayload({...approvalEditPayload, owner_position: e.target.value})}
                                                            />
                                                        ) : (
                                                            <p className="text-slate-800 dark:text-slate-200 font-bold leading-relaxed">{selectedApproval.payload.owner_position || <span className="italic opacity-50">Empty</span>}</p>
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
                                            ? (canSystemApprove() || user?.user?.is_superuser
                                                ? 'System approval required. New risk proposals will be reflected across all projects.'
                                                : 'Project approval required. Approving will add this risk to this project only; it will not be reflected across other projects.')
                                            : 'System approval active. Approving this request will update all projects.'}
                                    </span>
                                </div>
                                {isEditingApproval ? (
                                    <div className="flex gap-4">
                                        <button 
                                            type="button"
                                            onClick={handleCancelApprovalEdit}
                                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white border border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 py-3 text-sm font-bold shadow-sm"
                                        >
                                            <X size={16} /> Cancel
                                        </button>
                                        <button 
                                            type="button"
                                            onClick={handleSaveApprovalEdit}
                                            disabled={saving}
                                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-indigo-600 hover:bg-indigo-700 text-white py-3 text-sm font-bold shadow-md disabled:opacity-50"
                                        >
                                            <Save size={16} /> {saving ? 'Saving...' : 'Save Changes'}
                                        </button>
                                    </div>
                                ) : (
                                    <div className="flex gap-4">
                                        <button 
                                            type="button" 
                                            onClick={async () => {
                                                const ok = await handleApproval(selectedApproval.id, 'reject');
                                                if (ok) setSelectedApproval(null);
                                            }} 
                                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-white border border-slate-200 text-slate-700 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 py-3 text-sm font-bold shadow-sm"
                                        >
                                            <X size={16} /> Reject Request
                                        </button>
                                        
                                        {selectedApproval.status === 'PENDING' && (
                                            <button 
                                                type="button" 
                                                onClick={handleStartApprovalEdit}
                                                className="flex-1 inline-flex items-center justify-center gap-1 rounded-md bg-indigo-50 border border-indigo-200 text-indigo-700 hover:bg-indigo-100 dark:bg-indigo-950/30 dark:border-indigo-800/50 dark:text-indigo-400 dark:hover:bg-indigo-950/50 py-3 text-sm font-bold shadow-sm"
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
                                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-md py-3 text-sm font-bold shadow-md shadow-emerald-250 dark:shadow-none bg-emerald-600 text-white hover:bg-emerald-700"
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
                widthClass="max-w-md"
            >
                <div className="space-y-4">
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
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={() => setRejectionModalOpen(false)}
                            className="flex-1 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={submitRejection}
                            disabled={saving || !rejectionReason.trim()}
                            className="flex-1 px-4 py-2 text-xs font-bold text-white bg-rose-600 rounded-lg hover:bg-rose-700 transition disabled:opacity-50"
                        >
                            {saving ? 'Rejecting...' : 'Confirm Rejection'}
                        </button>
                    </div>
                </div>
            </Modal>

            {/* Approval Note Modal */}
            <Modal
                isOpen={approvalNoteModalOpen}
                onClose={() => setApprovalNoteModalOpen(false)}
                title="Approve Request"
                widthClass="max-w-md"
            >
                <div className="space-y-4">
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
                    <div className="flex gap-3">
                        <button
                            type="button"
                            onClick={() => setApprovalNoteModalOpen(false)}
                            className="flex-1 px-4 py-2 text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition"
                        >
                            Cancel
                        </button>
                        <button
                            type="button"
                            onClick={submitApproval}
                            disabled={saving}
                            className="flex-1 px-4 py-2 text-xs font-bold text-white bg-emerald-600 rounded-lg hover:bg-emerald-700 transition disabled:opacity-50"
                        >
                            {saving ? 'Approving...' : 'Confirm Approval'}
                        </button>
                    </div>
                </div>
            </Modal>
        </>
    );
};

export default ProjectRiskSheet;
