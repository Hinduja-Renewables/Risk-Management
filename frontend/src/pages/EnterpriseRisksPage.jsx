import React, { useState, useEffect, useRef } from "react";
import axios from "axios";
import PageTitleBar from "../components/common/PageTitleBar";
import SectionCard from "../components/common/SectionCard";
import Modal from "../components/common/Modal";
import ConfirmDialog from "../components/common/ConfirmDialog";
import { 
  Shield, 
  Upload, 
  Plus, 
  Search, 
  Trash2, 
  Edit, 
  Filter, 
  Loader2, 
  FileText, 
  AlertTriangle, 
  CheckCircle2, 
  RefreshCw,
  ChevronDown,
  X
} from "lucide-react";
import clsx from "clsx";
import { useAuth } from "../contexts/AuthContext";

const EnterpriseRisksPage = () => {
  const { canEdit, canView } = useAuth();
  // State variables
  const [risks, setRisks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  
  // Search & Filter state
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedCriticality, setSelectedCriticality] = useState("All");
  
  // Modal states
  const [isAddEditModalOpen, setIsAddEditModalOpen] = useState(false);
  const [editingRisk, setEditingRisk] = useState(null);
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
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
    const interval = setInterval(() => loadRisks(true), 30000);
    return () => clearInterval(interval);
  }, []);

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
    setIsAddEditModalOpen(true);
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
      } else {
        await axios.post("/api/enterprise-risks/", submitData);
      }
      setIsAddEditModalOpen(false);
      loadRisks();
    } catch (err) {
      console.error("Error saving enterprise risk:", err);
      alert("Failed to save entry. Please check the fields.");
      setLoading(false);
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

  const filteredRisks = risks.filter(risk => {
    const matchesSearch = 
      (risk.risk_title || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (risk.risk_code || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (risk.risk_description || "").toLowerCase().includes(searchTerm.toLowerCase()) ||
      (risk.risk_sub_category || "").toLowerCase().includes(searchTerm.toLowerCase());
      
    const matchesCategory = selectedCategory === "All" || risk.risk_category === selectedCategory;
    const matchesCriticality = selectedCriticality === "All" || 
      (risk.criticality || "").toLowerCase() === selectedCriticality.toLowerCase();

    return matchesSearch && matchesCategory && matchesCriticality;
  });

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
    <div className="w-full flex-1 flex flex-col gap-4 animate-slide-in min-h-0">
      {/* Page Title & Actions */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <PageTitleBar title="Enterprise Risk Register" />
        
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
              className="btn-primary h-10 flex-1 sm:flex-initial flex items-center justify-center gap-2 text-white font-bold bg-emerald-600 hover:bg-emerald-700"
            >
              <Plus size={16} /> Add Risk Entry
            </button>
          </div>
        )}
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-row flex-wrap gap-3 items-center bg-white dark:bg-slate-900 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm">
        {/* Search */}
        <div className="relative w-64 shrink-0">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
          <input 
            type="text" 
            placeholder="Search risks..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full pl-10 pr-4 py-2 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all text-sm font-normal text-slate-800 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>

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
        {loading ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 space-y-3">
            <Loader2 size={32} className="animate-spin text-emerald-500" />
            <span className="text-sm font-semibold text-slate-400">Loading Enterprise Risk Register...</span>
          </div>
        ) : error ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 text-center max-w-md mx-auto space-y-3">
            <AlertTriangle size={48} className="text-amber-500" />
            <h3 className="text-lg font-bold text-slate-800 dark:text-slate-200">Error Loading Data</h3>
            <p className="text-sm text-slate-500">{error}</p>
            <button onClick={loadRisks} className="btn-primary h-9 px-4 font-bold text-xs mt-2">
              Try Again
            </button>
          </div>
        ) : filteredRisks.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center py-16 text-center max-w-sm mx-auto space-y-3">
            <Shield size={48} className="text-slate-300 dark:text-slate-700 animate-pulse" />
            <h3 className="text-lg font-bold text-slate-700 dark:text-slate-300">No Enterprise Risks Found</h3>
            <p className="text-xs text-slate-400">
              {risks.length === 0 
                ? "The enterprise risk register is empty. You can import the excel file template or add a row manually." 
                : "No rows match your current search queries or filter selections."}
            </p>
            {risks.length === 0 && (
              <div className="flex gap-2 mt-4">
                <button onClick={() => setIsImportModalOpen(true)} className="btn-secondary h-9 px-4 text-xs font-bold">
                  Import Template
                </button>
                <button onClick={handleOpenAddModal} className="btn-primary h-9 px-4 text-xs font-bold">
                  Add Risk Row
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="overflow-auto w-full flex-1 min-h-0 relative bg-white dark:bg-slate-900">
            <table className="w-full border-collapse text-left border-spacing-0" style={{ tableLayout: 'fixed', minWidth: '3970px' }}>
              <colgroup>
                <col style={{ width: '60px', minWidth: '60px' }} />
                <col style={{ width: '100px', minWidth: '100px' }} />
                <col style={{ width: '350px', minWidth: '350px' }} />
                <col style={{ width: '130px', minWidth: '130px' }} />
                <col style={{ width: '450px', minWidth: '450px' }} />
                <col style={{ width: '240px', minWidth: '240px' }} />
                <col style={{ width: '240px', minWidth: '240px' }} />
                <col style={{ width: '240px', minWidth: '240px' }} />
                <col style={{ width: '220px', minWidth: '220px' }} />
                <col style={{ width: '350px', minWidth: '350px' }} />
                <col style={{ width: '350px', minWidth: '350px' }} />
                <col style={{ width: '160px', minWidth: '160px' }} />
                <col style={{ width: '130px', minWidth: '130px' }} />
                <col style={{ width: '150px', minWidth: '150px' }} />
                <col style={{ width: '300px', minWidth: '300px' }} />
                <col style={{ width: '130px', minWidth: '130px' }} />
                <col style={{ width: '130px', minWidth: '130px' }} />
                <col style={{ width: '180px', minWidth: '180px' }} />
                {canEdit('enterprise_risk') && <col style={{ width: '110px', minWidth: '110px' }} />}
              </colgroup>
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-700">
                  <th className="py-3 px-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-b border-slate-200 dark:border-slate-700" style={{ left: 0 }}>S.No.</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-b border-slate-200 dark:border-slate-700" style={{ left: '60px' }}>Code</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-30 border-r border-b border-slate-200 dark:border-slate-700" style={{ left: '160px' }}>Risk Title</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider text-center sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Criticality</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Risk Description</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Category</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Sub-category</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Owner</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Impact Area</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Existing Controls</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Mitigation Measures</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Timeline</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider text-center sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Target Rating</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider text-center sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Mitigation Status</th>
                  <th className="py-3 px-4 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Remarks</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider text-center sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Review Date</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider text-center sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Next Review</th>
                  <th className="py-3 px-3 text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-20 border-b border-slate-200 dark:border-slate-700">Quarterly Rating</th>
                  {canEdit('enterprise_risk') && <th className="py-3 px-3 text-center text-xs font-bold text-slate-500 uppercase tracking-wider sticky top-0 bg-slate-100 dark:bg-slate-800 z-30 border-l border-b border-slate-200 dark:border-slate-700" style={{ right: 0 }}>Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filteredRisks.map((risk, index) => {
                  const isEven = index % 2 === 1;
                  const rowBg = isEven
                    ? 'bg-slate-50 dark:bg-slate-800'
                    : 'bg-white dark:bg-slate-900';
                  const stickyBg = isEven
                    ? 'bg-slate-50 dark:bg-slate-800'
                    : 'bg-white dark:bg-slate-900';
                  const stickyHover = 'group-hover:bg-slate-100 dark:group-hover:bg-slate-700';
                  return (
                  <tr 
                    key={risk.id}
                    className={clsx(
                      "hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors group",
                      rowBg
                    )}
                  >
                    {/* S.No */}
                    <td className={clsx("py-3 px-3 text-center text-sm font-semibold text-slate-400 sticky border-r border-slate-100 dark:border-slate-800 z-10 transition-colors", stickyBg, stickyHover)} style={{ left: 0 }}>
                      {risk.s_no !== null ? risk.s_no : index + 1}
                    </td>
                    
                    {/* Risk Code */}
                    <td className={clsx("py-3 px-3 text-sm font-bold text-slate-800 dark:text-slate-100 sticky border-r border-slate-100 dark:border-slate-800 z-10 transition-colors", stickyBg, stickyHover)} style={{ left: '60px' }}>
                      {risk.risk_code || `ER-${String(index + 1).padStart(2, '0')}`}
                    </td>

                    {/* Risk Title */}
                    <td className={clsx("py-3 px-4 text-sm font-bold text-slate-800 dark:text-slate-100 sticky border-r border-slate-100 dark:border-slate-800 z-10 transition-colors", stickyBg, stickyHover)} style={{ left: '160px' }}>
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.risk_title}>
                        {risk.risk_title}
                      </div>
                    </td>
 
                    {/* Criticality */}
                    <td className="py-3 px-3 text-center">
                      <span className={clsx("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider", getCriticalityBadge(risk.criticality))}>
                        {risk.criticality || "Medium"}
                      </span>
                    </td>

                    {/* Risk Description */}
                    <td className="py-3 px-4">
                      <div className="text-xs font-normal text-slate-600 dark:text-slate-400 whitespace-normal break-words py-1 leading-normal">
                        {risk.risk_description}
                      </div>
                    </td>

                    {/* Category */}
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.risk_category}>
                        {risk.risk_category}
                      </div>
                    </td>

                    {/* Sub-category */}
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.risk_sub_category}>
                        {risk.risk_sub_category}
                      </div>
                    </td>

                    {/* Owner */}
                    <td className="py-3 px-4 text-xs font-medium text-slate-700 dark:text-slate-300">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.risk_owner}>
                        {risk.risk_owner}
                      </div>
                    </td>

                    {/* Impact Area */}
                    <td className="py-3 px-4 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.impact_area}>
                        {risk.impact_area}
                      </div>
                    </td>

                    {/* Existing Controls */}
                    <td className="py-3 px-4">
                      <div className="text-xs font-normal text-slate-600 dark:text-slate-400 whitespace-normal break-words py-1 whitespace-pre-line leading-normal" title={risk.existing_controls}>
                        {risk.existing_controls}
                      </div>
                    </td>

                    {/* Mitigation Measures */}
                    <td className="py-3 px-4">
                      <div className="text-xs font-normal text-slate-600 dark:text-slate-400 whitespace-normal break-words py-1 whitespace-pre-line leading-normal" title={risk.mitigation_measures}>
                        {risk.mitigation_measures}
                      </div>
                    </td>

                    {/* Timeline */}
                    <td className="py-3 px-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.timeline}>
                        {risk.timeline}
                      </div>
                    </td>

                    {/* Target rating */}
                    <td className="py-3 px-3 text-center">
                      <span className={clsx("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold uppercase", getCriticalityBadge(risk.target_risk_rating))}>
                        {risk.target_risk_rating || "Medium"}
                      </span>
                    </td>

                    {/* Action plan status */}
                    <td className="py-3 px-3 text-center">
                      <span className={clsx("inline-flex px-2.5 py-0.5 rounded-full text-[10px] font-bold", getStatusBadge(risk.action_plan_status))}>
                        {risk.action_plan_status || "Planned"}
                      </span>
                    </td>

                    {/* Remarks */}
                    <td className="py-3 px-4">
                      <div className="text-xs font-normal text-slate-600 dark:text-slate-400 whitespace-normal break-words py-1 whitespace-pre-line leading-normal" title={risk.remarks}>
                        {risk.remarks}
                      </div>
                    </td>

                    {/* Review date */}
                    <td className="py-3 px-3 text-center text-xs font-medium text-slate-500">
                      {risk.review_date || "-"}
                    </td>

                    {/* Next review date */}
                    <td className="py-3 px-3 text-center text-xs font-medium text-slate-500">
                      {risk.next_review_date || "-"}
                    </td>

                    {/* Quarterly risk rating update */}
                    <td className="py-3 px-3 text-xs font-medium text-slate-600 dark:text-slate-400">
                      <div className="whitespace-normal break-words py-1 leading-normal" title={risk.quarterly_risk_rating}>
                        {risk.quarterly_risk_rating}
                      </div>
                    </td>

                    {/* Actions Sticky right */}
                    {canEdit('enterprise_risk') && (
                      <td className={clsx("py-3 px-3 text-center sticky border-l border-slate-100 dark:border-slate-800 z-10 transition-colors", stickyBg, stickyHover)} style={{ right: 0 }}>
                        <div className="flex items-center justify-center gap-1.5 opacity-80 group-hover:opacity-100">
                          <button 
                            onClick={() => handleOpenEditModal(risk)}
                            className="p-1 text-slate-400 hover:text-emerald-500 hover:bg-emerald-50 dark:hover:bg-emerald-950/20 rounded transition"
                            title="Edit Row"
                          >
                            <Edit size={14} />
                          </button>
                          <button 
                            onClick={() => handleOpenDeleteConfirm(risk)}
                            className="p-1 text-slate-400 hover:text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/20 rounded transition"
                            title="Delete Row"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    )}
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      {/* Add / Edit Row Modal */}
      <Modal 
        isOpen={isAddEditModalOpen} 
        onClose={() => setIsAddEditModalOpen(false)} 
        title={editingRisk ? `Edit Enterprise Risk: ${formData.risk_code}` : "Add New Enterprise Risk"}
        widthClass="max-w-4xl"
      >
        <form onSubmit={handleFormSubmit} className="space-y-6 py-2">
          <div className="space-y-6 pb-16">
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

          <div className="sticky bottom-[-13px] bg-white dark:bg-slate-900 pt-4 pb-3 -mx-4 px-6 border-t border-slate-200 dark:border-slate-800 z-20 flex justify-end gap-3 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)]">
            <button 
              type="button" 
              onClick={() => setIsAddEditModalOpen(false)}
              className="btn-secondary h-10 px-5 font-bold"
            >
              Cancel
            </button>
            <button 
              type="submit"
              className="btn-primary h-10 px-6 font-bold bg-emerald-600 hover:bg-emerald-700 text-white"
            >
              {editingRisk ? "Save Changes" : "Create Entry"}
            </button>
          </div>
        </form>
      </Modal>

      {/* Import Excel Modal */}
      <Modal 
        isOpen={isImportModalOpen} 
        onClose={() => {
          setIsImportModalOpen(false);
          setImportFile(null);
          setImportStatus(null);
        }} 
        title="Import Enterprise Risk Register Excel"
        widthClass="max-w-md"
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

          {/* Actions */}
          <div className="flex justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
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
              className="btn-primary h-9 px-4 text-xs font-bold bg-emerald-600 text-white disabled:opacity-50"
              disabled={!importFile || importLoading}
            >
              {importLoading ? (
                <>
                  <Loader2 size={14} className="animate-spin" /> Importing...
                </>
              ) : "Start Import"}
            </button>
          </div>
        </div>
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
