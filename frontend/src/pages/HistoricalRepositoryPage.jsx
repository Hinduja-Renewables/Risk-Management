import { useEffect, useMemo, useState, useRef } from 'react';
import { Archive, Filter, Calendar, ChevronLeft, ChevronRight } from 'lucide-react';
import axios from 'axios';
import PageTitleBar from '../components/common/PageTitleBar';
import SectionCard from '../components/common/SectionCard';
import { useToast } from '../contexts/ToastContext';

const currentMonth = () => new Date().toISOString().slice(0, 7);

const MonthPicker = ({ value, onChange }) => {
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
    if (!value) return 'Select Month';
    const [year, mIndex] = value.split('-');
    const mName = months[parseInt(mIndex) - 1]?.label || '';
    return `${mName} ${year}`;
  };

  const [selectedY, selectedM] = value ? value.split('-') : ['', ''];

  return (
    <div className="relative inline-block w-full" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full flex items-center justify-between px-3.5 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg shadow-sm focus:outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all text-sm font-normal text-slate-700 dark:text-slate-200 min-w-[180px]"
      >
        <span className="flex items-center gap-2">
          <Calendar size={15} className="text-slate-400 dark:text-slate-500" />
          <span className="font-semibold">{getDisplayLabel()}</span>
        </span>
      </button>

      {isOpen && (
        <div className="absolute left-0 mt-2 z-50 w-64 p-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl shadow-xl animate-slide-in">
          <div className="flex items-center justify-between mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev - 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronLeft size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
            <span className="text-sm font-black text-slate-800 dark:text-white">{currentYear}</span>
            <button
              type="button"
              onClick={() => setCurrentYear(prev => prev + 1)}
              className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded transition"
            >
              <ChevronRight size={16} className="text-slate-600 dark:text-slate-400" />
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {months.map((m) => {
              const isSelected = selectedY === currentYear.toString() && selectedM === m.value;
              return (
                <button
                  key={m.value}
                  type="button"
                  onClick={() => handleMonthSelect(m.value)}
                  className={`py-2 text-[12px] font-bold rounded-lg transition-all duration-150 ${
                    isSelected
                      ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/10'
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
      if (projects.length === 0) {
        const projRes = await axios.get('/api/projects/');
        setProjects(projRes.data);
      }
    } catch (err) {
      console.error("Failed to load projects list", err);
    }

    try {
      const params = new URLSearchParams();
      if (month && /^\d{4}-\d{2}$/.test(month)) {
        params.set('month', month);
      } else if (month) {
        // If date format is incomplete or invalid, skip API call and clear snapshots
        setSnapshots([]);
        setLoading(false);
        return;
      }
      if (project) params.set('project', project);

      const historyRes = await axios.get(`/api/projects/history/?${params.toString()}`);
      setSnapshots(historyRes.data);
    } catch (err) {
      // Gracefully clear snapshots if error (such as a 400 Bad Request) occurs, showing "no data" elegantly
      setSnapshots([]);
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
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end shrink-0">
          <div>
            <label className="field-label">Month</label>
            <MonthPicker value={month} onChange={setMonth} />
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
    </div>
  );
};

export default HistoricalRepositoryPage;
