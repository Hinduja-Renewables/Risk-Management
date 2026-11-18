import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import { useNavigate, useParams, useLocation } from "react-router-dom";
import PageTitleBar from "../components/common/PageTitleBar";
import SectionCard from "../components/common/SectionCard";
import Modal from "../components/common/Modal";
import ConfirmDialog from "../components/common/ConfirmDialog";
import EmptyState from "../components/common/EmptyState";
import DataTable from "../components/common/DataTable";
import BulkEditModal from "../components/common/BulkEditModal";
import DetailPageHeader from "../components/common/DetailPageHeader";
import useIsDesktop from "../hooks/useIsDesktop";
import { useLiveRefresh } from "../contexts/RealtimeContext";
import {
  Shield,
  Upload,
  Plus,
  Trash2,
  Edit,
  Filter,
  Loader2,
  FileText,
  AlertTriangle,
  CheckCircle2,
  RefreshCw,
  ChevronRight,
  X
} from "lucide-react";
import clsx from "clsx";
import { useAuth } from "../contexts/AuthContext";

const EnterpriseRisksPage = () => {
  const { canEdit, canView } = useAuth();
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const { id: routeRiskId } = useParams();
  const location = useLocation();
  const isEditRoute = location.pathname.endsWith('/edit');
  // State variables
  const [risks, setRisks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  // Desktop-only: view/edit open as modals over the list instead of navigating
  // to the mobile subpage routes.
  const [viewingRisk, setViewingRisk] = useState(null);
  
  // Search & Filter state
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedCriticality, setSelectedCriticality] = useState("All");
  
  // Modal states
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [isBulkEditOpen, setIsBulkEditOpen] = useState(false);
  const [bulkApplying, setBulkApplying] = useState(false);
  const [isDeleteConfirmOpen, setIsDeleteConfirmOpen] = useState(false);
  const [riskToDelete, setRiskToDelete] = useState(null);
  
  // Form state
  const [formData, setFormData] = useState({
    s_no: "",
    risk_code: "",
    risk_title: "",
    risk_description: "",
    risk_category: "",
    risk_sub_category: "",
    likelihood: "",
    impact: "",
    is_sufficient: "",
    criticality: "",
    risk_owner: "",
    impact_area: "",
    existing_controls: "",
    mitigation_measures: "",
    timeline: "",
    target_risk_rating: "",
    action_plan_status: "",
    remarks: "",
    review_date: "",
    next_review_date: "",
    quarterly_risk_rating: ""
  });
  
  // Import file state
  const [importFile, setImportFile] = useState(null);
  const [importLoading, setImportLoading] = useState(false);
  const [importStatus, setImportStatus] = useState(null);
  
  const fileInputRef = useRef(null);

  // Fetch risks from backend
  const loadRisks = async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const response = await axios.get("/api/enterprise-risks/");
      setRisks(response.data);
    } catch (err) {
      console.error("Error fetching enterprise risks:", err);
      setError("Failed to load enterprise risks. Please make sure the backend is active.");
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    loadRisks();
  }, []);

  useLiveRefresh('enterprise-risks', () => loadRisks(true));

  // Form handle change
  const handleFormChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: value
    }));
  };

  // Open add modal
  const handleOpenAddModal = () => {
    setEditingRisk(null);
    setFormData({
      s_no: (risks.length + 1).toString(),
      risk_code: `ER-${String(risks.length + 1).padStart(2, '0')}`,
      risk_title: "",
      risk_description: "",
      risk_category: "",
      risk_sub_category: "",
      likelihood: "",
      impact: "",
      is_sufficient: "",
      criticality: "Medium",
      risk_owner: "",
      impact_area: "",
      existing_controls: "",
      mitigation_measures: "",
      timeline: "",
      target_risk_rating: "Medium",
      action_plan_status: "Planned",
      remarks: "",
      review_date: "",
      next_review_date: "",
      quarterly_risk_rating: ""
    });
    setIsAddEditModalOpen(true);
  };

  // Open edit modal
  const handleOpenEditModal = (risk) => {
    setEditingRisk(risk);
    setFormData({
      s_no: risk.s_no ? risk.s_no.toString() : "",
      risk_code: risk.risk_code || "",
      risk_title: risk.risk_title || "",
      risk_description: risk.risk_description || "",
      risk_category: risk.risk_category || "",
      risk_sub_category: risk.risk_sub_category || "",
      criticality: risk.criticality || "Medium",
      risk_owner: risk.risk_owner || "",
      impact_area: risk.impact_area || "",
      likelihood: risk.likelihood ?? "",
      impact: risk.impact ?? "",
      is_sufficient: risk.is_sufficient || "",
      existing_controls: risk.existing_controls || "",
      mitigation_measures: risk.mitigation_measures || "",
      timeline: risk.timeline || "",
      target_risk_rating: risk.target_risk_rating || "Medium",
      action_plan_status: risk.action_plan_status || "Planned",
      remarks: risk.remarks || "",
      review_date: risk.review_date || "",
      next_review_date: risk.next_review_date || "",
      quarterly_risk_rating: risk.quarterly_risk_rating || ""
    });
  };

  // Keeps `editingRisk` (and the form it drives) in sync with the /edit route,
  // so the edit subpage works whether reached via the pencil icon or a direct
  // link/refresh, and clears it once the user navigates away from /edit.
  useEffect(() => {
    if (isEditRoute && routeRiskId) {
      const risk = risks.find((r) => String(r.id) === routeRiskId);
      if (risk && editingRisk?.id !== risk.id) {
        handleOpenEditModal(risk);
      }
    } else if (!isEditRoute && editingRisk) {
      setEditingRisk(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditRoute, routeRiskId, risks]);

  // Desktop: open as a modal over the list. Mobile: navigate to the subpage.
  const openRisk = (risk) => {
    if (isDesktop) {
      setViewingRisk(risk);
    } else {
      navigate(`/enterprise-risks/${risk.id}`, { state: { risk } });
    }
  };

  const openEditForRisk = (risk) => {
    if (isDesktop) {
      setViewingRisk(null);
      handleOpenEditModal(risk);
      setIsAddEditModalOpen(true);
    } else {
      navigate(`/enterprise-risks/${risk.id}/edit`);
    }
  };

  // Handle Form Submit
  const handleFormSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    
    // Convert s_no to float or null
    const submitData = {
      ...formData,
      s_no: formData.s_no ? parseFloat(formData.s_no) : null,
      review_date: formData.review_date || null,
      next_review_date: formData.next_review_date || null
    };

    try {
      if (editingRisk) {
        await axios.put(`/api/enterprise-risks/${editingRisk.id}/`, submitData);
        if (isEditRoute) {
          navigate(`/enterprise-risks/${editingRisk.id}`);
        } else {
          setIsAddEditModalOpen(false);
        }
      } else {
        await axios.post("/api/enterprise-risks/", submitData);
        setIsAddEditModalOpen(false);
      }
      loadRisks();
    } catch (err) {
      console.error("Error saving enterprise risk:", err);
      alert("Failed to save entry. Please check the fields.");
      setLoading(false);
    }
  };

  const handleBulkApply = async (changes) => {
    setBulkApplying(true);
    try {
      await axios.post("/api/enterprise-risks/bulk_update/", { ids: selectedIds, changes });
      setSelectedIds([]);
      loadRisks();
      return true;
    } catch (err) {
      alert(err.response?.data?.detail || "Bulk update failed. Please check the values.");
      return false;
    } finally {
      setBulkApplying(false);
    }
  };

  // Handle Delete Confirmation
  const handleOpenDeleteConfirm = (risk) => {
    setRiskToDelete(risk);
    setIsDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!riskToDelete) return;
    setLoading(true);
    try {
      await axios.delete(`/api/enterprise-risks/${riskToDelete.id}/`);
      setIsDeleteConfirmOpen(false);
      setRiskToDelete(null);
      loadRisks();
    } catch (err) {
      console.error("Error deleting risk:", err);
      alert("Failed to delete the risk entry.");
      setLoading(false);
    }
  };

  // Handle File Input Change
  const handleFileChange = (e) => {
    if (e.target.files && e.target.files[0]) {
      setImportFile(e.target.files[0]);
      setImportStatus(null);
    }
  };

  // Drag & Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      setImportFile(e.dataTransfer.files[0]);
      setImportStatus(null);
    }
  };

  // Handle Import Excel
  const handleImportExcelSubmit = async () => {
    if (!importFile) return;
    setImportLoading(true);
    setImportStatus(null);
    
    const uploadFormData = new FormData();
    uploadFormData.append("file", importFile);

    try {
      const response = await axios.post("/api/enterprise-risks/import_excel/", uploadFormData, {
        headers: {
          "Content-Type": "multipart/form-data"
        }
      });
      setImportStatus({
        type: "success",
        message: response.data.message || "Import completed successfully!"
      });
      setImportFile(null);
      loadRisks();
    } catch (err) {
      console.error("Error importing file:", err);
      setImportStatus({
        type: "error",
        message: err.response?.data?.detail || "Error occurred while uploading the file. Make sure it follows the template structure."
      });
    } finally {
      setImportLoading(false);
    }
  };

  // Filter and search risks
  const categories = ["All", ...new Set(risks.map(r => r.risk_category).filter(Boolean))];
  const criticalities = ["All", "High", "Medium", "Low"];

  // The page keeps its own Category / Criticality selects (they sit above the
  // table alongside Import / Add); DataTable owns search, per-column filters,
  // sorting, paging and export from here on.
  const filteredRisks = risks.filter(risk => {
    const matchesCategory = selectedCategory === "All" || risk.risk_category === selectedCategory;
    const matchesCriticality = selectedCriticality === "All" ||
      (risk.criticality || "").toLowerCase() === selectedCriticality.toLowerCase();
    return matchesCategory && matchesCriticality;
  });

  const wrap = (val) => (
    <div className="whitespace-normal break-words py-1 leading-normal" title={val}>{val}</div>
  );

  // Criticality tag styles
  const getCriticalityBadge = (criticality) => {
    const term = (criticality || "").toLowerCase();
    if (term === "high" || term === "critical") {
      return "bg-rose-50 dark:bg-rose-950/30 text-rose-600 dark:text-rose-400 border border-rose-100 dark:border-rose-900/50";
    }
    if (term === "medium") {
      return "bg-amber-50 dark:bg-amber-950/30 text-amber-600 dark:text-amber-400 border border-amber-100 dark:border-amber-900/50";
    }
    return "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50";
  };

  // Status Plan style
  const getStatusBadge = (status) => {
    const term = (status || "").toLowerCase();
    if (term === "in progress") {
      return "bg-blue-50 dark:bg-blue-950/30 text-blue-600 dark:text-blue-400 border border-blue-100 dark:border-blue-900/50";
    }
    if (term === "completed") {
      return "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-600 dark:text-emerald-400 border border-emerald-100 dark:border-emerald-900/50";
    }
    return "bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-800";
  };

  const columns = [
    {
      key: 's_no',
      label: 'S.No.',
      width: '60px',
      sticky: 'left',
      className: 'text-center',
      render: (val, risk) => <span className="font-semibold text-slate-400">{val !== null ? val : risks.indexOf(risk) + 1}</span>,
    },
    {
      key: 'risk_code',
      label: 'Code',
      width: '100px',
      sticky: 'left',
      render: (val, risk) => <span className="font-bold text-slate-800 dark:text-slate-100">{val || `ER-${String(risks.indexOf(risk) + 1).padStart(2, '0')}`}</span>,
    },
    {
      key: 'risk_title',
      label: 'Risk Title',
      width: '350px',
      sticky: 'left',
      render: (val) => <div className="whitespace-normal break-words py-1 leading-normal font-bold text-slate-800 dark:text-slate-100" title={val}>{val}</div>,
    },
    {
      key: 'criticality',
      label: 'Criticality',
      width: '130px',
      className: 'text-center',
      filterType: 'select',
      filterOptions: ['High', 'Medium', 'Low'],
      render: (val) => (
        <span className={clsx("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider", getCriticalityBadge(val))}>
          {val || "Medium"}
        </span>
      ),
    },
    { key: 'risk_score', label: 'Risk Score', width: '110px', className: 'text-center', render: (val) => val ?? '-' },
    { key: 'risk_description', label: 'Risk Description', width: '450px', render: wrap },
    {
      key: 'risk_category',
      label: 'Category',
      width: '240px',
      filterType: 'select',
      filterOptions: categories.filter(c => c !== 'All'),
      render: wrap,
    },
    { key: 'risk_sub_category', label: 'Sub-category', width: '240px', render: wrap },
    { key: 'risk_owner', label: 'Owner', width: '240px', render: wrap },
    { key: 'likelihood', label: 'Likelihood', width: '120px', render: wrap },
    { key: 'impact', label: 'Impact', width: '100px', render: wrap },
    { key: 'is_sufficient', label: 'Sufficient? (Y/N)', width: '140px', render: wrap },
    { key: 'impact_area', label: 'Impact Area', width: '220px', render: wrap },
    { key: 'existing_controls', label: 'Existing Controls', width: '350px', render: (val) => <div className="whitespace-pre-line break-words py-1 leading-normal" title={val}>{val}</div> },
    { key: 'mitigation_measures', label: 'Mitigation Measures', width: '350px', render: (val) => <div className="whitespace-pre-line break-words py-1 leading-normal" title={val}>{val}</div> },
    { key: 'timeline', label: 'Timeline', width: '160px', render: wrap },
    {
      key: 'target_risk_rating',
      label: 'Target Rating',
      width: '130px',
      className: 'text-center',
      filterType: 'select',
      filterOptions: ['High', 'Medium', 'Low'],
      render: (val) => (
        <span className={clsx("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase", getCriticalityBadge(val))}>{val || "Medium"}</span>
      ),
    },
    {
      key: 'action_plan_status',
      label: 'Mitigation Status',
      width: '150px',
      className: 'text-center',
      filterType: 'select',
      filterOptions: [...new Set(risks.map(r => r.action_plan_status).filter(Boolean))],
      render: (val) => (
        <span className={clsx("inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold", getStatusBadge(val))}>{val || "Planned"}</span>
      ),
    },
    { key: 'remarks', label: 'Remarks', width: '300px', render: (val) => <div className="whitespace-pre-line break-words py-1 leading-normal" title={val}>{val}</div> },
    { key: 'review_date', label: 'Review Date', width: '130px', className: 'text-center', filterType: 'date-range', render: (val) => val || '-' },
    { key: 'next_review_date', label: 'Next Review', width: '130px', className: 'text-center', filterType: 'date-range', render: (val) => val || '-' },
    { key: 'quarterly_risk_rating', label: 'Quarterly Rating', width: '180px', render: wrap },
    ...(canEdit('enterprise_risk') ? [{
      key: 'actions',
      label: 'Actions',
      width: '110px',
      sticky: 'right',
      sortable: false,
      filterable: false,
      exportable: false,
      className: 'text-center',
      render: (_val, risk) => (
        <div className="flex items-center justify-center gap-1.5">
          <button
            onClick={() => openEditForRisk(risk)}
            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition"
            title="Edit"
          >
            <Edit size={14} />
          </button>
          <button
            onClick={() => handleOpenDeleteConfirm(risk)}
            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
            title="Delete"
          >
            <Trash2 size={14} />
          </button>
        </div>
      ),
    }] : []),
  ];

  // Dashboard Stats calculations
  const highCount = risks.filter(r => (r.criticality || "").toLowerCase() === "high").length;
  const medCount = risks.filter(r => (r.criticality || "").toLowerCase() === "medium").length;
  const lowCount = risks.filter(r => (r.criticality || "").toLowerCase() === "low").length;
  const inProgressCount = risks.filter(r => (r.action_plan_status || "").toLowerCase() === "in progress").length;

  // Access control check
  if (!canView('enterprise_risk')) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm min-h-[400px]">
        <Shield className="h-16 w-16 text-rose-500 mb-4 animate-bounce" />
        <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Access Denied</h2>
        <p className="text-slate-500 dark:text-slate-400 max-w-md mx-auto">
          You do not have the required permissions to view the Enterprise Risk Register. Please contact your system administrator.
        </p>
      </div>
    );
  }

  return (
    <div className="w-full flex-1 flex flex-col gap-4 animate-fade-in min-h-0">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <PageTitleBar title="Enterprise Risk Register" sticky />
        
        {canEdit('enterprise_risk') && (
          <div className="flex items-center gap-3 shrink-0 w-full sm:w-auto">
            <button 
              onClick={() => setIsImportModalOpen(true)}
              className="btn-secondary h-10 flex-1 sm:flex-initial flex items-center justify-center gap-2 text-slate-700 dark:text-slate-300 font-bold border-slate-200 dark:border-slate-800 hover:bg-slate-50"
            >
              <Upload size={16} /> Import Excel
            </button>
            
            <button 
              onClick={handleOpenAddModal}
              className="btn-primary h-10 flex-1 sm:flex-initial flex items-center justify-center gap-2 text-white font-bold"
            >
              <Plus size={16} /> Add Risk Entry
            </button>
          </div>
        )}
      </div>

      {/* Filter Bar - search lives in the table toolbar */}
      <div className="flex flex-row flex-wrap gap-3 items-center bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        {/* Category Filter */}
        <div className="flex gap-2 items-center shrink-0 ml-auto">
          <span className="text-xs font-bold text-slate-400 whitespace-nowrap hidden sm:inline"><Filter size={12} className="inline mr-1" /> Category:</span>
          <select 
            value={selectedCategory} 
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-48 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500"
          >
            {categories.map(cat => (
              <option key={cat} value={cat} className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100">{cat}</option>
            ))}
          </select>
        </div>

        {/* Criticality Filter */}
        <div className="flex gap-2 items-center shrink-0">
          <span className="text-xs font-bold text-slate-400 whitespace-nowrap hidden sm:inline"><Shield size={12} className="inline mr-1" /> Criticality:</span>
          <select 
            value={selectedCriticality} 
            onChange={(e) => setSelectedCriticality(e.target.value)}
            className="w-36 px-3 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm text-slate-800 dark:text-slate-100 focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500"
          >
            {criticalities.map(crit => (
              <option key={crit} value={crit} className="bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100">{crit}</option>
            ))}
          </select>
        </div>
        
        {/* Refresh button */}
        <button 
          onClick={loadRisks}
          className="p-2 text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl transition shrink-0"
          title="Refresh List"
        >
          <RefreshCw size={16} className={clsx(loading && "animate-spin")} />
        </button>
      </div>

      {/* Risks Table Card */}
      <SectionCard noPadding={true} className="border border-slate-200 dark:border-slate-800 shadow-xl rounded-2xl overflow-hidden bg-white dark:bg-slate-900/50 flex-1 flex flex-col min-h-0">
        {error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 text-center max-w-md mx-auto space-y-3">
            <AlertTriangle size={48} className="text-amber-500" />
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Error Loading Data</h3>
            <p className="text-sm text-slate-500">{error}</p>
            <button onClick={loadRisks} className="btn-primary h-9 px-4 font-bold text-xs mt-2">
              Try Again
            </button>
          </div>
        ) : (
          <>
            {/* Mobile: minimal S.No/Code/Title list + subpage */}
            <div className="sm:hidden flex-1 flex flex-col min-h-0">
              {loading ? (
                <div className="flex-1 flex flex-col gap-2 p-3">
                  {[...Array(6)].map((_, i) => (
                    <div key={i} className="h-14 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse" />
                  ))}
                </div>
              ) : filteredRisks.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center p-3">
                  <EmptyState
                    title="No Enterprise Risks Found"
                    description={risks.length === 0
                      ? "The enterprise risk register is empty. Import the excel template or add a row manually."
                      : "No rows match your current filter selections."}
                    action={canEdit('enterprise_risk') && risks.length === 0 ? (
                      <button onClick={() => setIsImportModalOpen(true)} className="btn-secondary !h-7 !px-3 text-[11px]">
                        Import Template
                      </button>
                    ) : null}
                  />
                </div>
              ) : (
                <div className="flex-1 overflow-y-auto min-h-0 p-3 flex flex-col gap-2">
                  {filteredRisks.map((risk, idx) => (
                    <div
                      key={risk.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/enterprise-risks/${risk.id}`, { state: { risk } })}
                      onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/enterprise-risks/${risk.id}`, { state: { risk } }); }}
                      className="flex items-center gap-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-left cursor-pointer hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-sm transition-all"
                    >
                      <span className="shrink-0 w-8 text-center text-[12px] font-semibold text-slate-400">
                        {risk.s_no !== null && risk.s_no !== undefined ? risk.s_no : idx + 1}
                      </span>
                      <span className="shrink-0 w-24 text-[12px] font-bold text-slate-800 dark:text-slate-100 truncate">
                        {risk.risk_code || `ER-${String(idx + 1).padStart(2, '0')}`}
                      </span>
                      <span className="min-w-0 flex-1 text-[13px] font-semibold text-slate-700 dark:text-slate-300 truncate" title={risk.risk_title}>
                        {risk.risk_title}
                      </span>
                      {canEdit('enterprise_risk') && (
                        <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            onClick={() => navigate(`/enterprise-risks/${risk.id}/edit`)}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40 rounded-lg transition"
                            title="Edit"
                          >
                            <Edit size={14} />
                          </button>
                          <button
                            onClick={() => handleOpenDeleteConfirm(risk)}
                            className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                            title="Delete"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      )}
                      <ChevronRight size={16} className="shrink-0 text-slate-300" />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Desktop: original full DataTable, unchanged */}
            <div className="hidden sm:flex flex-1 flex-col min-h-0 p-3">
              <DataTable
                columns={columns}
                rows={filteredRisks}
                rowKey="id"
                loading={loading}
                onRowClick={(risk) => openRisk(risk)}
                minWidth="3970px"
                selectable={canEdit('enterprise_risk')}
                selectedRows={selectedIds}
                onSelectedRowsChange={setSelectedIds}
                exportFileName="Enterprise_Risk_Register"
                emptyTitle="No Enterprise Risks Found"
                emptyDescription={risks.length === 0
                  ? "The enterprise risk register is empty. Import the excel template or add a row manually."
                  : "No rows match your current search queries or filter selections."}
                actions={canEdit('enterprise_risk') ? (
                  <>
                    {selectedIds.length > 0 && (
                      <button onClick={() => setIsBulkEditOpen(true)} className="btn-primary !h-7 !px-3 text-[11px]">
                        Bulk Edit ({selectedIds.length})
                      </button>
                    )}
                    {risks.length === 0 && (
                      <button onClick={() => setIsImportModalOpen(true)} className="btn-secondary !h-7 !px-3 text-[11px]">
                        Import Template
                      </button>
                    )}
                  </>
                ) : null}
              />
            </div>
          </>
        )}
      </SectionCard>

      <BulkEditModal
        isOpen={isBulkEditOpen}
        onClose={() => setIsBulkEditOpen(false)}
        count={selectedIds.length}
        applying={bulkApplying}
        onApply={handleBulkApply}
        fields={[
          { key: 'risk_owner', label: 'Risk Owner', type: 'text' },
          { key: 'risk_category', label: 'Risk Category', type: 'text' },
          { key: 'risk_sub_category', label: 'Risk Sub-Category', type: 'text' },
          { key: 'impact_area', label: 'Impact Area', type: 'text' },
          { key: 'criticality', label: 'Criticality', type: 'text' },
          { key: 'is_sufficient', label: 'Controls Sufficient?', type: 'select', options: [{ value: 'Y', label: 'Y' }, { value: 'N', label: 'N' }] },
          { key: 'action_plan_status', label: 'Action Plan Status', type: 'text' },
          { key: 'timeline', label: 'Timeline', type: 'text' },
          { key: 'target_risk_rating', label: 'Target Risk Rating', type: 'text' },
          { key: 'next_review_date', label: 'Next Review Date', type: 'date' },
        ]}
      />

      {/* Add Row Modal / Edit Row Subpage */}
      {(() => {
        const formEl = (
        <form onSubmit={handleFormSubmit} className="space-y-6 py-2">
          <div className={clsx("space-y-6", isEditRoute ? "pb-2" : "pb-16")}>
            <div>
              <label className="field-label">S. No.</label>
              <input 
                type="number" 
                name="s_no" 
                value={formData.s_no} 
                onChange={handleFormChange}
                className="field-input" 
                required
              />
            </div>
            <div>
              <label className="field-label">Risk Code</label>
              <input 
                type="text" 
                name="risk_code" 
                value={formData.risk_code} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. ER-01"
                required
              />
            </div>
            <div>
              <label className="field-label">Criticality</label>
              <select 
                name="criticality" 
                value={formData.criticality} 
                onChange={handleFormChange}
                className="field-input"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>

            <div>
              <label className="field-label">Risk Title</label>
              <input 
                type="text" 
                name="risk_title" 
                value={formData.risk_title} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="Provide a clear, brief risk title"
                required
              />
            </div>

            <div>
              <label className="field-label">Risk Description</label>
              <textarea 
                name="risk_description" 
                value={formData.risk_description} 
                onChange={handleFormChange}
                rows={4}
                className="field-input min-h-[100px]" 
                placeholder="Describe the risk causes, event, and consequences..."
                required
              />
            </div>

            <div>
              <label className="field-label">Risk Category</label>
              <input 
                type="text" 
                name="risk_category" 
                value={formData.risk_category} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. Strategic"
              />
            </div>
            <div>
              <label className="field-label">Risk Sub-category</label>
              <input 
                type="text" 
                name="risk_sub_category" 
                value={formData.risk_sub_category} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. Project Execution"
              />
            </div>
            <div>
              <label className="field-label">Risk Owner (Department)</label>
              <input 
                type="text" 
                name="risk_owner" 
                value={formData.risk_owner} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="Department or Role"
              />
            </div>

            <div>
              <label className="field-label">Impact Area</label>
              <input 
                type="text" 
                name="impact_area" 
                value={formData.impact_area} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. Financial, Operational"
              />
            </div>
            <div>
              <label className="field-label">Timeline</label>
              <input 
                type="text" 
                name="timeline" 
                value={formData.timeline} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. By Q3 FY26-27"
              />
            </div>

            <div>
              <label className="field-label">Existing Controls</label>
              <textarea 
                name="existing_controls" 
                value={formData.existing_controls} 
                onChange={handleFormChange}
                rows={3}
                className="field-input min-h-[80px]" 
                placeholder="List existing protocols or active safety measures..."
              />
            </div>
            <div>
              <label className="field-label">Action Plan / Mitigation Measures</label>
              <textarea 
                name="mitigation_measures" 
                value={formData.mitigation_measures} 
                onChange={handleFormChange}
                rows={3}
                className="field-input min-h-[80px]" 
                placeholder="Outline future action plan to lower criticality..."
              />
            </div>

            <div>
              <label className="field-label">Target Risk Rating</label>
              <select 
                name="target_risk_rating" 
                value={formData.target_risk_rating} 
                onChange={handleFormChange}
                className="field-input"
              >
                <option value="High">High</option>
                <option value="Medium">Medium</option>
                <option value="Low">Low</option>
              </select>
            </div>
            <div>
              <label className="field-label">Action Plan Status</label>
              <select 
                name="action_plan_status" 
                value={formData.action_plan_status} 
                onChange={handleFormChange}
                className="field-input"
              >
                <option value="Planned">Planned</option>
                <option value="In Progress">In Progress</option>
                <option value="Completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="field-label">Likelihood (1-5)</label>
              <input type="number" min="1" max="5" name="likelihood" value={formData.likelihood} onChange={handleFormChange} className="field-input" />
            </div>
            <div>
              <label className="field-label">Impact (1-5)</label>
              <input type="number" min="1" max="5" name="impact" value={formData.impact} onChange={handleFormChange} className="field-input" />
            </div>
            <div>
              <label className="field-label">Is it sufficient? (Y/N)</label>
              <select name="is_sufficient" value={formData.is_sufficient} onChange={handleFormChange} className="field-input">
                <option value="">-</option>
                <option value="Y">Y</option>
                <option value="N">N</option>
              </select>
            </div>
            <div>
              <label className="field-label">Quarterly Rating Update</label>
              <input 
                type="text" 
                name="quarterly_risk_rating" 
                value={formData.quarterly_risk_rating} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="e.g. Q1 - Medium"
              />
            </div>

            <div>
              <label className="field-label">Review Date</label>
              <input 
                type="date" 
                name="review_date" 
                value={formData.review_date} 
                onChange={handleFormChange}
                className="field-input" 
              />
            </div>
            <div>
              <label className="field-label">Next Review Date</label>
              <input 
                type="date" 
                name="next_review_date" 
                value={formData.next_review_date} 
                onChange={handleFormChange}
                className="field-input" 
              />
            </div>

            <div>
              <label className="field-label">Remarks</label>
              <input 
                type="text" 
                name="remarks" 
                value={formData.remarks} 
                onChange={handleFormChange}
                className="field-input" 
                placeholder="Additional comments or MD/CEO action notes"
              />
            </div>
          </div>

          {/* Sticky, not fixed: the root `zoom` makes viewport-anchored positioning
              unreliable, so pin to the scroll container instead. */}
          <div className={clsx(
            "flex justify-end gap-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 z-20 sticky",
            isEditRoute
              ? "bottom-0 py-3"
              : "bottom-[-13px] pt-4 pb-3 -mx-4 px-6 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]"
          )}>
            <button
              type="button"
              onClick={() => isEditRoute ? navigate(`/enterprise-risks/${editingRisk.id}`) : setIsAddEditModalOpen(false)}
              className="btn-secondary h-10 px-5 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary h-10 px-6 font-bold text-white"
            >
              {editingRisk ? "Save Changes" : "Create Entry"}
            </button>
          </div>
        </form>
        );

        if (isEditRoute && editingRisk) {
          return (
            <div className="space-y-4 animate-fade-in pb-4">
              <DetailPageHeader title={`Edit: ${formData.risk_code}`} backTo={`/enterprise-risks/${editingRisk.id}`} />
              <SectionCard className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md">
                {formEl}
              </SectionCard>
            </div>
          );
        }

        return (
          <Modal
            isOpen={isAddEditModalOpen}
            onClose={() => setIsAddEditModalOpen(false)}
            title={editingRisk ? `Edit Enterprise Risk: ${formData.risk_code}` : "Add New Enterprise Risk"}
          >
            {formEl}
          </Modal>
        );
      })()}

      {/* Import Excel Modal */}
      <Modal 
        isOpen={isImportModalOpen} 
        onClose={() => {
          setIsImportModalOpen(false);
          setImportFile(null);
          setImportStatus(null);
        }} 
        title="Import Enterprise Risk Register Excel"
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setIsImportModalOpen(false);
                setImportFile(null);
                setImportStatus(null);
              }}
              className="btn-secondary h-9 px-4 text-xs font-bold"
              disabled={importLoading}
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleImportExcelSubmit}
              className="btn-primary h-9 px-4 text-xs font-bold disabled:opacity-50"
              disabled={!importFile || importLoading}
            >
              {importLoading ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Importing...
                </>
              ) : "Start Import"}
            </button>
          </>
        }
      >
        <div className="space-y-4 py-2">
          <p className="text-xs text-slate-500 leading-relaxed">
            Upload the standard enterprise risk register excel workbook sheet. 
            The system will parse it starting from <span className="font-bold text-slate-700 dark:text-slate-200">Row 4</span>, importing all rows. 
            <br />
            <span className="text-rose-500 font-medium">Warning:</span> This operation will replace all existing entries in the Enterprise Risk Register database.
          </p>

          {/* Drag and Drop Zone */}
          <div 
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={clsx(
              "border-2 border-dashed rounded-2xl p-6 text-center cursor-pointer transition flex flex-col items-center justify-center min-h-[140px]",
              importFile 
                ? "border-emerald-500 bg-emerald-50/10 dark:bg-emerald-950/10" 
                : "border-slate-200 dark:border-slate-800 hover:border-slate-350 hover:bg-slate-50 dark:hover:bg-slate-800/20"
            )}
          >
            <input 
              type="file" 
              ref={fileInputRef} 
              onChange={handleFileChange}
              accept=".xlsx,.xlsm"
              className="hidden" 
            />
            {importFile ? (
              <div className="flex flex-col items-center space-y-2">
                <FileText size={40} className="text-emerald-500" />
                <span className="text-sm font-bold text-slate-800 dark:text-slate-100 truncate max-w-[260px]">{importFile.name}</span>
                <span className="text-xs text-slate-400">{(importFile.size / 1024).toFixed(1)} KB</span>
              </div>
            ) : (
              <div className="flex flex-col items-center space-y-2 text-slate-400">
                <Upload size={40} className="text-slate-300 dark:text-slate-700" />
                <span className="text-xs font-semibold text-slate-600 dark:text-slate-400">Drag and drop file here, or click to browse</span>
                <span className="text-[10px] text-slate-400">Supports .xlsx and .xlsm formats</span>
              </div>
            )}
          </div>

          {/* Status Message */}
          {importStatus && (
            <div className={clsx(
              "p-3.5 rounded-xl border text-xs flex gap-2.5 items-start",
              importStatus.type === "success" 
                ? "bg-emerald-50 dark:bg-emerald-950/20 border-emerald-250 text-emerald-800 dark:text-emerald-400" 
                : "bg-rose-50 dark:bg-rose-950/20 border-rose-250 text-rose-800 dark:text-rose-400"
            )}>
              {importStatus.type === "success" ? <CheckCircle2 size={16} className="shrink-0 mt-0.5" /> : <AlertTriangle size={16} className="shrink-0 mt-0.5" />}
              <span className="leading-relaxed">{importStatus.message}</span>
            </div>
          )}

        </div>
      </Modal>

      {/* View Risk Modal (desktop only) */}
      <Modal
        isOpen={!!viewingRisk}
        onClose={() => setViewingRisk(null)}
        title={viewingRisk?.risk_title}
        footer={viewingRisk && (
          <>
            {canEdit('enterprise_risk') && (
              <button type="button" onClick={() => openEditForRisk(viewingRisk)} className="btn-primary">
                <Edit size={16} /> Edit
              </button>
            )}
            <button type="button" onClick={() => setViewingRisk(null)} className="btn-secondary">
              Close
            </button>
          </>
        )}
      >
        {viewingRisk && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[10px] font-normal uppercase tracking-wide text-slate-500 dark:text-slate-400">
                {viewingRisk.risk_code}
              </span>
              <span className={clsx("inline-flex px-2.5 py-1 rounded-full text-[11px] font-bold uppercase tracking-wide", getCriticalityBadge(viewingRisk.criticality))}>
                {viewingRisk.criticality || 'Medium'}
              </span>
            </div>
            <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed">{viewingRisk.risk_description || 'No description'}</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5 text-[12px]">
              {[
                ['Category', viewingRisk.risk_category],
                ['Sub-category', viewingRisk.risk_sub_category],
                ['Owner (Department)', viewingRisk.risk_owner],
                ['Likelihood', viewingRisk.likelihood],
                ['Impact', viewingRisk.impact],
                ['Sufficient? (Y/N)', viewingRisk.is_sufficient],
                ['Impact Area', viewingRisk.impact_area],
                ['Target Risk Rating', viewingRisk.target_risk_rating],
                ['Mitigation Status', viewingRisk.action_plan_status],
                ['Timeline', viewingRisk.timeline],
                ['Quarterly Rating', viewingRisk.quarterly_risk_rating],
                ['Review Date', viewingRisk.review_date],
                ['Next Review Date', viewingRisk.next_review_date],
              ].map(([label, val]) => (
                <div key={label}>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">{label}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{val || '-'}</span>
                </div>
              ))}
            </div>
            <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Existing Controls</span>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 whitespace-pre-line">{viewingRisk.existing_controls || '-'}</p>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Mitigation Measures</span>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 whitespace-pre-line">{viewingRisk.mitigation_measures || '-'}</p>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Remarks</span>
                <p className="text-[12px] text-slate-500 dark:text-slate-400 whitespace-pre-line">{viewingRisk.remarks || '-'}</p>
              </div>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete Confirmation */}
      <ConfirmDialog
        isOpen={isDeleteConfirmOpen}
        title="Delete Enterprise Risk Entry"
        message={`Are you sure you want to permanently delete the enterprise risk entry ${riskToDelete?.risk_code || ""}: "${riskToDelete?.risk_title || ""}"? This action cannot be undone.`}
        confirmText="Yes, Delete Row"
        cancelText="Cancel"
        onConfirm={handleConfirmDelete}
        onCancel={() => {
          setIsDeleteConfirmOpen(false);
          setRiskToDelete(null);
        }}
        tone="danger"
      />
    </div>
  );
};

export default EnterpriseRisksPage;
