import { useEffect, useMemo, useState } from 'react';
import { Filter, GitCompare } from 'lucide-react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import SnapshotDatePicker from '../components/common/SnapshotDatePicker';
import CompareSnapshotsModal from '../components/risk/CompareSnapshotsModal';
import { useToast } from '../contexts/ToastContext';

const HistoricalRepositoryPage = () => {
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

        <div className="flex-1 overflow-y-auto overflow-x-auto min-h-0 border border-slate-100 dark:border-slate-800 rounded-md">
          <table className="w-full min-w-[1000px] text-[12px] border-separate border-spacing-0">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Date</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Project</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Category</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Sub-risk</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-right">Score</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Justification</th>
                <th className="sticky top-0 bg-slate-900 text-white z-10 px-4 py-2 text-left">Mitigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center font-bold text-slate-400">Loading...</td></tr>
              ) : snapshots.length === 0 ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center font-bold text-slate-400">No snapshots for this filter.</td></tr>
              ) : snapshots.map((snapshot) => (
                <tr key={snapshot.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-bold text-slate-500 border-b border-slate-100 dark:border-slate-800">{snapshot.snapshot_date}</td>
                  <td className="px-4 py-3 font-black text-slate-800 dark:text-slate-100 border-b border-slate-100 dark:border-slate-800">{snapshot.project_details?.code}</td>
                  <td className="px-4 py-3 text-slate-500 border-b border-slate-100 dark:border-slate-800">{snapshot.category_name}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300 border-b border-slate-100 dark:border-slate-800">{snapshot.sub_risk_details?.name}</td>
                  <td className="px-4 py-3 text-right font-black text-blue-600 border-b border-slate-100 dark:border-slate-800">{Number(snapshot.risk_score).toFixed(1)}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs border-b border-slate-100 dark:border-slate-800">{snapshot.justification || '-'}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs border-b border-slate-100 dark:border-slate-800">{snapshot.mitigation_action || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>

      <CompareSnapshotsModal
        isOpen={compareOpen}
        onClose={() => setCompareOpen(false)}
        projects={projects}
      />
    </div>
  );
};

export default HistoricalRepositoryPage;
