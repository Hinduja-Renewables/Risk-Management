import { useEffect, useMemo, useState } from 'react';
import { Filter, GitCompare, ChevronRight, Archive } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import SnapshotDatePicker from '../components/common/SnapshotDatePicker';
import CompareSnapshotsModal from '../components/risk/CompareSnapshotsModal';
import EmptyState from '../components/common/EmptyState';
import DataTable from '../components/common/DataTable';
import Modal from '../components/common/Modal';
import useIsDesktop from '../hooks/useIsDesktop';
import { useToast } from '../contexts/ToastContext';

const SnapshotField = ({ label, children }) => (
  <div>
    <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide">{label}</span>
    <span className="font-semibold text-slate-700 dark:text-slate-300">{children || '-'}</span>
  </div>
);

const HistoricalRepositoryPage = () => {
  const navigate = useNavigate();
  const isDesktop = useIsDesktop();
  const [viewingSnapshot, setViewingSnapshot] = useState(null);
  const [snapshots, setSnapshots] = useState([]);
  const [projects, setProjects] = useState([]);
  const [availableDates, setAvailableDates] = useState([]);
  const [selectedDate, setSelectedDate] = useState('');
  const [project, setProject] = useState('');
  const [loading, setLoading] = useState(true);
  const [compareOpen, setCompareOpen] = useState(false);
  const { pushToast } = useToast();

  useEffect(() => {
    const loadProjects = async () => {
      try {
        const projRes = await axios.get('/api/projects/');
        setProjects(projRes.data);
      } catch (err) {
        console.error("Failed to load projects list", err);
      }
    };
    loadProjects();
  }, []);

  // Available snapshot dates are scoped to the selected project (or global if none picked).
  // Re-fetch whenever the project filter changes, and drop a now-invalid selected date.
  useEffect(() => {
    const loadAvailableDates = async () => {
      try {
        const params = new URLSearchParams();
        if (project) params.set('project', project);
        const res = await axios.get(`/api/projects/snapshot_dates/?${params.toString()}`);
        setAvailableDates(res.data);
        setSelectedDate((prev) => (prev && res.data.includes(prev) ? prev : (res.data[res.data.length - 1] || '')));
      } catch (err) {
        console.error("Failed to load snapshot dates", err);
        setAvailableDates([]);
      }
    };
    loadAvailableDates();
  }, [project]);

  useEffect(() => {
    const fetchData = async () => {
      if (!selectedDate) {
        setSnapshots([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        const params = new URLSearchParams();
        params.set('date', selectedDate);
        if (project) params.set('project', project);

        const historyRes = await axios.get(`/api/projects/history/?${params.toString()}`);
        setSnapshots(historyRes.data);
      } catch (err) {
        setSnapshots([]);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, [selectedDate, project]);


  // DataTable filters/sorts on flat row[key] values, so flatten the nested
  // project/sub-risk details once here rather than in every column render.
  const rows = useMemo(() => snapshots.map((snapshot) => ({
    id: snapshot.id,
    snapshot_date: snapshot.snapshot_date,
    project_code: snapshot.project_details?.code || '-',
    category_name: snapshot.category_name || '-',
    sub_risk: snapshot.sub_risk_details?.name || '-',
    risk_score: Number(snapshot.risk_score || 0),
    justification: snapshot.justification || '-',
    mitigation_action: snapshot.mitigation_action || '-',
  })), [snapshots]);

  const columns = useMemo(() => [
    { key: 'snapshot_date', label: 'Date', filterType: 'date-range', render: (val) => <span className="font-bold text-slate-500 dark:text-slate-400">{val}</span> },
    { key: 'project_code', label: 'Project', render: (val) => <span className="font-black text-slate-800 dark:text-slate-100">{val}</span> },
    { key: 'category_name', label: 'Category', render: (val) => <span className="text-slate-500 dark:text-slate-400">{val}</span> },
    { key: 'sub_risk', label: 'Sub-risk' },
    {
      key: 'risk_score',
      label: 'Score',
      className: 'text-center',
      render: (val) => <span className="font-black text-blue-600">{val.toFixed(1)}</span>,
    },
    { key: 'justification', label: 'Justification', render: (val) => <div className="max-w-xs text-slate-500 dark:text-slate-400">{val}</div> },
    { key: 'mitigation_action', label: 'Mitigation', render: (val) => <div className="max-w-xs text-slate-500 dark:text-slate-400">{val}</div> },
  ], []);

  const openSnapshot = (snapshot) => {
    if (isDesktop) {
      setViewingSnapshot(snapshot);
    } else {
      navigate(`/historical-repository/${snapshot.id}`, { state: { snapshot } });
    }
  };

  const summary = useMemo(() => {
    const projectsSeen = new Set(snapshots.map((item) => item.project));
    // Match the Dashboard's average score, which only counts risks with likelihood > 2.
    // Older snapshots were archived before this field was captured (likelihood is null) —
    // don't exclude those, only exclude rows we positively know are likelihood <= 2.
    const scored = snapshots.filter((item) => item.likelihood === null || item.likelihood === undefined || Number(item.likelihood) > 2);
    const avg = scored.length
      ? scored.reduce((sum, item) => sum + Number(item.risk_score || 0), 0) / scored.length
      : 0;
    return { projects: projectsSeen.size, risks: snapshots.length, avg: avg.toFixed(1) };
  }, [snapshots]);

  return (
    <div className="space-y-4 animate-slide-in h-full flex flex-col pb-4 min-h-0">
      <PageTitleBar title="Historical Repository"/>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 shrink-0">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold text-slate-400">Projects</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.projects}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold text-slate-400">Snapshot Rows</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.risks}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold text-slate-400">Average Score</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.avg}</p>
        </div>
      </div>

      <SectionCard
        className="border border-slate-200 dark:border-slate-800 shadow-sm rounded-md overflow-hidden flex-1 flex flex-col min-h-0"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between shrink-0">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
            <div>
              <label className="field-label">Snapshot Date</label>
              <SnapshotDatePicker value={selectedDate} onChange={setSelectedDate} availableDates={availableDates} />
            </div>
            <div>
              <label className="field-label">Project</label>
              <select className="field-input min-w-[220px]" value={project} onChange={(e) => setProject(e.target.value)}>
                <option value="">All projects</option>
                {projects.map((item) => (
                  <option key={item.id} value={item.id}>{item.code} - {item.name}</option>
                ))}
              </select>
            </div>
            <div className="inline-flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-[12px] font-bold text-slate-500 dark:bg-slate-800">
              <Filter size={14} /> {selectedDate || 'No date selected'}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setCompareOpen(true)}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 dark:bg-slate-100 px-4 py-2.5 text-[12px] font-bold text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-white transition shadow-sm shrink-0"
          >
            <GitCompare size={14} /> Compare Snapshots
          </button>
        </div>

        {/* Mobile: minimal date/project/sub-risk list + subpage */}
        <div className="sm:hidden flex-1 overflow-y-auto min-h-0">
          {loading ? (
            <div className="space-y-2">
              {[...Array(6)].map((_, i) => (
                <div key={i} className="h-16 rounded-md bg-slate-100 dark:bg-slate-800 animate-pulse" />
              ))}
            </div>
          ) : snapshots.length === 0 ? (
            <EmptyState title="No snapshots for this filter" description="Pick another snapshot date or project." />
          ) : (
            <div className="flex flex-col gap-2">
              {snapshots.map((snapshot) => (
                <button
                  key={snapshot.id}
                  type="button"
                  onClick={() => openSnapshot(snapshot)}
                  className="flex items-center gap-3 rounded-md border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-left hover:border-blue-300 dark:hover:border-blue-800 hover:shadow-sm transition-all"
                >
                  <div className="shrink-0 p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-400">
                    <Archive size={16} />
                  </div>
                  <div className="min-w-0 flex-1 grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-0.5">
                    <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{snapshot.snapshot_date}</span>
                    <span className="text-[13px] font-black text-slate-800 dark:text-slate-100 truncate">{snapshot.project_details?.code || '-'}</span>
                    <span className="text-[13px] text-slate-600 dark:text-slate-300 truncate">{snapshot.sub_risk_details?.name || '-'}</span>
                  </div>
                  <ChevronRight size={16} className="shrink-0 text-slate-300" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Desktop: original full DataTable, unchanged, row click opens the subpage */}
        <div className="hidden sm:flex flex-1 flex-col min-h-0">
          <DataTable
            columns={columns}
            rows={rows}
            rowKey="id"
            loading={loading}
            onRowClick={(row) => {
              const snapshot = snapshots.find((s) => s.id === row.id);
              if (snapshot) openSnapshot(snapshot);
            }}
            minWidth="1000px"
            exportFileName={`Snapshots_${selectedDate || 'all'}`}
            emptyTitle="No snapshots for this filter"
            emptyDescription="Pick another snapshot date or project."
          />
        </div>
      </SectionCard>

      <Modal
        isOpen={!!viewingSnapshot}
        onClose={() => setViewingSnapshot(null)}
        title={viewingSnapshot?.sub_risk_details?.name || 'Snapshot'}
        widthClass="max-w-2xl"
      >
        {viewingSnapshot && (
          <div className="space-y-6">
            <div className="grid grid-cols-2 gap-x-6 gap-y-4 rounded-lg bg-slate-50 dark:bg-slate-800/40 p-5 text-[12px]">
              <SnapshotField label="Snapshot Date">{viewingSnapshot.snapshot_date}</SnapshotField>
              <SnapshotField label="Project">{viewingSnapshot.project_details?.code} — {viewingSnapshot.project_details?.name}</SnapshotField>
              <SnapshotField label="Category">{viewingSnapshot.category_name}</SnapshotField>
              <SnapshotField label="Risk Score">{Number(viewingSnapshot.risk_score || 0).toFixed(1)}</SnapshotField>
            </div>
            <div className="space-y-4 border-t border-enterprise-line dark:border-slate-800 pt-5">
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Justification</span>
                <p className="text-[12px] italic text-slate-500 dark:text-slate-400">{viewingSnapshot.justification || '-'}</p>
              </div>
              <div>
                <span className="block text-[10px] font-bold text-slate-400 uppercase tracking-wide mb-1">Mitigation action</span>
                <p className="text-[12px] text-slate-500 dark:text-slate-400">{viewingSnapshot.mitigation_action || '-'}</p>
              </div>
            </div>
            <div className="flex justify-end border-t border-enterprise-line dark:border-slate-800 pt-5">
              <button type="button" onClick={() => setViewingSnapshot(null)} className="btn-secondary">
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      <CompareSnapshotsModal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        projects={projects}
      />
    </div>
  );
};

export default HistoricalRepositoryPage;
