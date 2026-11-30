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

  // The page keeps its own Category select (they sit above the
  // table alongside Import / Add); DataTable owns search, per-column filters,
  // sorting, paging and export from here on.
  const filteredRisks = risks.filter(risk => {
    return selectedCategory === "All" || risk.risk_category === selectedCategory;
  });

  const wrap = (val) => (
    <div className="whitespace-normal break-words py-1 leading-normal" title={val}>{val}</div>
  );

  const pre = (val) => <div className="whitespace-pre-line break-words py-1 leading-normal" title={val}>{val}</div>;

  // Columns mirror the Enterprise Risk Register workbook, in the same order.
  // (Stored as: cause -> risk_title, justification -> remarks, mitigation -> existing_controls,
  // additional mitigation plan -> mitigation_measures.)
  const columns = [
    {
      key: 'risk_category',
      label: 'Risk Category',
      width: '240px',
      filterType: 'select',
      filterOptions: categories.filter(c => c !== 'All'),
      render: wrap,
    },
    {
      key: 'risk_title',
      label: 'Cause of Risk',
      width: '350px',
      render: (val) => <div className="whitespace-normal break-words py-1 leading-normal font-bold text-slate-800 dark:text-slate-100" title={val}>{val}</div>,
    },
    { key: 'risk_description', label: 'Description', width: '450px', render: pre },
    { key: 'likelihood', label: 'Likelihood', width: '110px', className: 'text-center', render: wrap },
    { key: 'impact', label: 'Impact', width: '100px', className: 'text-center', render: wrap },
    { key: 'risk_score', label: 'Risk Score', width: '110px', className: 'text-center', render: (val) => val ?? '-' },
    { key: 'remarks', label: 'Justification for Rating', width: '400px', render: pre },
    { key: 'existing_controls', label: 'Mitigation', width: '400px', render: pre },
    { key: 'is_sufficient', label: 'Is it sufficient? (Y/N)', width: '150px', className: 'text-center', render: wrap },
    { key: 'mitigation_measures', label: 'Additional Mitigation Plan', width: '400px', render: pre },
    { key: 'risk_owner', label: 'Owner', width: '240px', render: wrap },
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
            {/* Mobile: minimal cause list + subpage */}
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
                  {filteredRisks.map((risk) => (
                    <div
                      key={risk.id}
                      role="button"
                      tabIndex={0}
                      onClick={() => navigate(`/enterprise-risks/${risk.id}`, { state: { risk } })}
                      onKeyDown={(e) => { if (e.key === 'Enter') navigate(`/enterprise-risks/${risk.id}`, { state: { risk } }); }}
                      className="flex items-center gap-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-left cursor-pointer hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-sm transition-all"
                    >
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
                minWidth="2700px"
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
          { key: 'risk_owner', label: 'Owner', type: 'text' },
          { key: 'risk_category', label: 'Risk Category', type: 'text' },
          { key: 'is_sufficient', label: 'Is it sufficient? (Y/N)', type: 'select', options: [{ value: 'Y', label: 'Y' }, { value: 'N', label: 'N' }] },
        ]}
      />

      {/* Add Row Modal / Edit Row Subpage */}
      {(() => {
        const formEl = (
        <form onSubmit={handleFormSubmit} className="space-y-6 py-2">
          <div className={clsx("space-y-6", isEditRoute ? "pb-2" : "pb-16")}>
            <div>
              <label className="field-label">Risk Category</label>
              <input type="text" name="risk_category" value={formData.risk_category} onChange={handleFormChange} className="field-input" />
            </div>
            <div>
              <label className="field-label">Cause of Risk</label>
              <input type="text" name="risk_title" value={formData.risk_title} onChange={handleFormChange} className="field-input" required />
            </div>
            <div>
              <label className="field-label">Description</label>
              <textarea name="risk_description" value={formData.risk_description} onChange={handleFormChange} rows={4} className="field-input min-h-[100px]" required />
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
              <label className="field-label">Risk Score (Likelihood × Impact ÷ 5)</label>
              <input type="text" readOnly disabled value={formData.likelihood && formData.impact ? +(formData.likelihood * formData.impact / 5).toFixed(2) : '-'} className="field-input" />
            </div>
            <div>
              <label className="field-label">Justification for Rating</label>
              <textarea name="remarks" value={formData.remarks} onChange={handleFormChange} rows={3} className="field-input min-h-[80px]" />
            </div>
            <div>
              <label className="field-label">Mitigation</label>
              <textarea name="existing_controls" value={formData.existing_controls} onChange={handleFormChange} rows={3} className="field-input min-h-[80px]" />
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
              <label className="field-label">Additional Mitigation Plan</label>
              <textarea name="mitigation_measures" value={formData.mitigation_measures} onChange={handleFormChange} rows={3} className="field-input min-h-[80px]" />
            </div>
            <div>
              <label className="field-label">Owner</label>
              <input type="text" name="risk_owner" value={formData.risk_owner} onChange={handleFormChange} className="field-input" />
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
            <p className="text-[13px] text-slate-600 dark:text-slate-300 leading-relaxed whitespace-pre-line">{viewingRisk.risk_description || 'No description'}</p>
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5 text-[12px]">
              {[
                ['Risk Category', viewingRisk.risk_category],
                ['Owner', viewingRisk.risk_owner],
                ['Likelihood', viewingRisk.likelihood],
                ['Impact', viewingRisk.impact],
                ['Risk Score', viewingRisk.risk_score],
                ['Is it sufficient? (Y/N)', viewingRisk.is_sufficient],
              ].map(([label, val]) => (
                <div key={label}>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">{label}</span>
                  <span className="font-semibold text-slate-700 dark:text-slate-300">{val ?? '-'}</span>
                </div>
              ))}
            </div>
            <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
              {[
                ['Justification for Rating', viewingRisk.remarks],
                ['Mitigation', viewingRisk.existing_controls],
                ['Additional Mitigation Plan', viewingRisk.mitigation_measures],
              ].map(([label, val]) => (
                <div key={label}>
                  <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">{label}</span>
                  <p className="text-[12px] text-slate-500 dark:text-slate-400 whitespace-pre-line">{val || '-'}</p>
                </div>
              ))}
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
