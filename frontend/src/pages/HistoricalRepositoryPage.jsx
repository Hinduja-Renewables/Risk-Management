import { useEffect, useMemo, useState } from 'react';
import { Archive, Filter } from 'lucide-react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import { useToast } from '../contexts/ToastContext';

const currentMonth = () => new Date().toISOString().slice(0, 7);

const HistoricalRepositoryPage = () => {
  const [snapshots, setSnapshots] = useState([]);
  const [projects, setProjects] = useState([]);
  const [month, setMonth] = useState(currentMonth());
  const [project, setProject] = useState('');
  const [loading, setLoading] = useState(true);
  const { pushToast } = useToast();

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (month) params.set('month', month);
      if (project) params.set('project', project);
      const [historyRes, projectsRes] = await Promise.all([
        axios.get(`/api/projects/history/?${params.toString()}`),
        axios.get('/api/projects/'),
      ]);
      setSnapshots(historyRes.data);
      setProjects(projectsRes.data);
    } catch (err) {
      pushToast({ type: 'error', title: 'Error', message: 'Failed to load repository history.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [month, project]);

  const summary = useMemo(() => {
    const projectsSeen = new Set(snapshots.map((item) => item.project));
    const avg = snapshots.length
      ? snapshots.reduce((sum, item) => sum + Number(item.risk_score || 0), 0) / snapshots.length
      : 0;
    return { projects: projectsSeen.size, risks: snapshots.length, avg: avg.toFixed(1) };
  }, [snapshots]);

  return (
    <div className="space-y-4 animate-slide-in">
      <PageTitleBar title="Historical Repository" subtitle="Monthly archived risk snapshots" />
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Projects</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.projects}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Snapshot Rows</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.risks}</p>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <p className="text-[11px] font-bold uppercase tracking-widest text-slate-400">Average Score</p>
          <p className="mt-2 text-2xl font-black text-slate-900 dark:text-white">{summary.avg}</p>
        </div>
      </div>

      <SectionCard
        title="Monthly Data"
        rightNode={<Archive size={16} className="text-slate-400" />}
        className="border border-slate-200 shadow-sm rounded-md"
      >
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <div>
            <label className="field-label">Month</label>
            <input type="month" className="field-input min-w-[180px]" value={month} onChange={(e) => setMonth(e.target.value)} />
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
            <Filter size={14} /> {month || 'All months'}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-slate-900 text-white">
                <th className="px-4 py-2 text-left">Date</th>
                <th className="px-4 py-2 text-left">Project</th>
                <th className="px-4 py-2 text-left">Category</th>
                <th className="px-4 py-2 text-left">Sub-risk</th>
                <th className="px-4 py-2 text-right">Score</th>
                <th className="px-4 py-2 text-left">Justification</th>
                <th className="px-4 py-2 text-left">Mitigation</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {loading ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center font-bold text-slate-400">Loading...</td></tr>
              ) : snapshots.length === 0 ? (
                <tr><td colSpan="7" className="px-4 py-8 text-center font-bold text-slate-400">No snapshots for this filter.</td></tr>
              ) : snapshots.map((snapshot) => (
                <tr key={snapshot.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                  <td className="px-4 py-3 font-bold text-slate-500">{snapshot.snapshot_date}</td>
                  <td className="px-4 py-3 font-black text-slate-800 dark:text-slate-100">{snapshot.project_details?.code}</td>
                  <td className="px-4 py-3 text-slate-500">{snapshot.category_name}</td>
                  <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{snapshot.sub_risk_details?.name}</td>
                  <td className="px-4 py-3 text-right font-black text-blue-600">{Number(snapshot.risk_score).toFixed(1)}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs">{snapshot.justification || '-'}</td>
                  <td className="px-4 py-3 text-slate-500 max-w-xs">{snapshot.mitigation_action || '-'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </SectionCard>
    </div>
  );
};

export default HistoricalRepositoryPage;
