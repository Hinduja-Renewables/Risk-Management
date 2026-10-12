import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import Modal from '../common/Modal';
import SnapshotDatePicker from '../common/SnapshotDatePicker';
import { Sparkles, TrendingUp, TrendingDown, Layers, ShieldAlert, CheckCircle2, ArrowRight } from 'lucide-react';
import clsx from 'clsx';

const FIELD_LABELS = {
  likelihood: 'Likelihood',
  impact: 'Impact',
  weightage: 'Weightage',
  risk_score: 'Risk Score',
  financial_impact: 'Financial Impact',
  other_impact: 'Other Impact',
  justification: 'Justification',
  mitigation_action: 'Mitigation Action',
};

const formatValue = (field, value) => {
  if (value === null || value === undefined || value === '') return '—';
  if (['likelihood', 'impact', 'weightage', 'risk_score', 'financial_impact'].includes(field)) {
    const num = Number(value);
    return Number.isNaN(num) ? value : num.toFixed(field === 'likelihood' || field === 'impact' ? 0 : 2);
  }
  return value;
};

const StatusBadge = ({ status }) => {
  if (status === 'added') {
    return <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-100 text-emerald-700 dark:bg-emerald-500/10 dark:text-emerald-400">Added</span>;
  }
  if (status === 'removed') {
    return <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-100 text-rose-700 dark:bg-rose-500/10 dark:text-rose-400">Removed</span>;
  }
  return <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-100 text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">Changed</span>;
};

const CompareSnapshotsModal = ({ isOpen, onClose, projects = [] }) => {
  const [compareProject, setCompareProject] = useState('');
  const [compareAvailableDates, setCompareAvailableDates] = useState([]);
  const [dateA, setDateA] = useState('');
  const [dateB, setDateB] = useState('');
  const [diffResult, setDiffResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Fetch available dates on open and whenever project changes
  useEffect(() => {
    if (!isOpen) {
      setCompareProject('');
      setCompareAvailableDates([]);
      setDateA('');
      setDateB('');
      setDiffResult(null);
      setError('');
      return;
    }

    const loadDates = async () => {
      try {
        const url = compareProject
          ? `/api/projects/snapshot_dates/?project=${compareProject}`
          : '/api/projects/snapshot_dates/';
        const res = await axios.get(url);
        const dates = res.data || [];
        setCompareAvailableDates(dates);

        if (dates.length >= 2) {
          setDateA(dates[0]); // oldest
          setDateB(dates[dates.length - 1]); // latest
        } else if (dates.length === 1) {
          setDateA(dates[0]);
          setDateB(dates[0]);
        } else {
          setDateA('');
          setDateB('');
        }
      } catch (err) {
        console.error('Failed to load snapshot dates for comparison', err);
        setCompareAvailableDates([]);
      }
    };

    loadDates();
  }, [isOpen, compareProject]);

  const canCompare = dateA && dateB && dateA !== dateB;

  const handleCompare = async (overrideA, overrideB) => {
    const a = overrideA || dateA;
    const b = overrideB || dateB;
    if (!a || !b || a === b) return;
    setLoading(true);
    setError('');
    setDiffResult(null);
    try {
      const params = { date_a: a, date_b: b };
      if (compareProject) params.project = compareProject;
      const res = await axios.get('/api/projects/compare_snapshots/', { params });
      setDiffResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to compare snapshots.');
    } finally {
      setLoading(false);
    }
  };

  const handleOldestToLatest = () => {
    if (compareAvailableDates.length < 2) return;
    const oldest = compareAvailableDates[0];
    const latest = compareAvailableDates[compareAvailableDates.length - 1];
    setDateA(oldest);
    setDateB(latest);
    handleCompare(oldest, latest);
  };

  // Derive rich analytical insights from comparison results
  const insights = useMemo(() => {
    if (!diffResult || !diffResult.results) return null;
    const results = diffResult.results;

    let added = 0;
    let removed = 0;
    let changed = 0;
    let escalated = [];
    let mitigated = [];
    let categoryCounts = {};

    results.forEach((r) => {
      if (r.status === 'added') added++;
      else if (r.status === 'removed') removed++;
      else changed++;

      const cat = r.category_name || 'Uncategorized';
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;

      const oldScore = Number(r.old?.risk_score);
      const newScore = Number(r.new?.risk_score);

      if (!Number.isNaN(oldScore) && !Number.isNaN(newScore)) {
        const delta = newScore - oldScore;
        if (delta > 0) {
          escalated.push({ ...r, delta: Number(delta.toFixed(2)), oldScore, newScore });
        } else if (delta < 0) {
          mitigated.push({ ...r, delta: Number(delta.toFixed(2)), oldScore, newScore });
        }
      }
    });

    escalated.sort((a, b) => b.delta - a.delta);
    mitigated.sort((a, b) => a.delta - b.delta);

    const sortedCategories = Object.entries(categoryCounts).sort((a, b) => b[1] - a[1]);

    const netScoreSum = results.reduce((acc, r) => {
      const o = Number(r.old?.risk_score || 0);
      const n = Number(r.new?.risk_score || 0);
      return acc + (n - o);
    }, 0);
    const avgScoreShift = results.length > 0 ? (netScoreSum / results.length).toFixed(2) : '0.00';

    return {
      total: results.length,
      added,
      removed,
      changed,
      escalated,
      mitigated,
      topEscalated: escalated.slice(0, 3),
      topMitigated: mitigated.slice(0, 3),
      topCategories: sortedCategories.slice(0, 3),
      avgScoreShift,
    };
  }, [diffResult]);

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Compare Snapshots" maxWidth="max-w-6xl">
      <div className="space-y-5">
        {/* Controls row */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap bg-slate-50 dark:bg-slate-800/40 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
          <div className="flex-1 min-w-[200px]">
            <label className="field-label">Project</label>
            <select
              className="field-input w-full"
              value={compareProject}
              onChange={(e) => setCompareProject(e.target.value)}
            >
              <option value="">All Projects (System-Wide)</option>
              {projects.map((item) => (
                <option key={item.id} value={item.id}>{item.code} - {item.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">From Snapshot</label>
            <SnapshotDatePicker value={dateA} onChange={setDateA} availableDates={compareAvailableDates} />
          </div>
          <div>
            <label className="field-label">To Snapshot</label>
            <SnapshotDatePicker value={dateB} onChange={setDateB} availableDates={compareAvailableDates} />
          </div>
          <div className="flex items-center gap-2 pt-1 sm:pt-0">
            <button
              type="button"
              disabled={!canCompare || loading}
              onClick={() => handleCompare()}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2.5 text-[12px] font-bold text-white shadow-sm transition"
            >
              {loading ? 'Comparing...' : 'Compare'}
            </button>
            {compareAvailableDates.length >= 2 && (
              <button
                type="button"
                onClick={handleOldestToLatest}
                className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 dark:bg-indigo-950/40 dark:hover:bg-indigo-900/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 px-3.5 py-2.5 text-[12px] font-bold transition shadow-sm"
                title="Automatically compare the oldest available snapshot to the latest with insights"
              >
                <Sparkles size={14} className="text-indigo-500" />
                Oldest vs Latest
              </button>
            )}
          </div>
        </div>

        {error && (
          <div className="rounded-md bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-4 py-3 text-[12px] font-semibold text-rose-700 dark:text-rose-400">
            {error}
          </div>
        )}

        {/* Executive Insights Panel */}
        {insights && (
          <div className="rounded-2xl border border-indigo-100 dark:border-indigo-900/40 bg-gradient-to-br from-indigo-50/60 via-white to-slate-50 dark:from-slate-900 dark:via-slate-900 dark:to-indigo-950/20 p-5 shadow-sm space-y-4">
            <div className="flex items-center justify-between pb-2 border-b border-indigo-100 dark:border-indigo-900/30">
              <div className="flex items-center gap-2">
                <span className="p-1.5 rounded-lg bg-indigo-600 text-white shadow-sm">
                  <Sparkles size={16} />
                </span>
                <div>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white">
                    Executive Insights & Snapshot Dynamics
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Analysis across {diffResult.date_a} <ArrowRight size={11} className="inline mx-1" /> {diffResult.date_b} ({diffResult.project_name || 'All Projects'})
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <span className={clsx(
                  "px-2.5 py-1 rounded-full text-[11px] font-extrabold",
                  Number(insights.avgScoreShift) > 0 ? "bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-400" :
                  Number(insights.avgScoreShift) < 0 ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-400" :
                  "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                )}>
                  Net Shift: {Number(insights.avgScoreShift) > 0 ? `+${insights.avgScoreShift}` : insights.avgScoreShift}
                </span>
              </div>
            </div>

            {/* Metrics cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Total Changes</span>
                <span className="text-xl font-black text-slate-900 dark:text-white">{insights.total}</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-bold text-rose-500 uppercase tracking-wider flex items-center gap-1">
                  <TrendingUp size={12} /> Escalated
                </span>
                <span className="text-xl font-black text-rose-600 dark:text-rose-400">{insights.escalated.length}</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider flex items-center gap-1">
                  <TrendingDown size={12} /> Mitigated
                </span>
                <span className="text-xl font-black text-emerald-600 dark:text-emerald-400">{insights.mitigated.length}</span>
              </div>
              <div className="p-3 rounded-xl bg-white dark:bg-slate-800/60 border border-slate-100 dark:border-slate-800 shadow-xs">
                <span className="text-[10px] font-bold text-blue-500 uppercase tracking-wider flex items-center gap-1">
                  <Layers size={12} /> Added / Removed
                </span>
                <span className="text-xl font-black text-slate-900 dark:text-white">+{insights.added} / -{insights.removed}</span>
              </div>
            </div>

            {/* Strategic Highlights columns */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
              {/* Top Escalations */}
              <div className="p-3.5 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/30">
                <span className="text-[11px] font-extrabold text-rose-700 dark:text-rose-400 flex items-center gap-1 mb-2">
                  <ShieldAlert size={13} /> Top Escalating Risks
                </span>
                {insights.topEscalated.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">No risks experienced score increases.</p>
                ) : (
                  <ul className="space-y-1.5 text-[11px]">
                    {insights.topEscalated.map((r, i) => (
                      <li key={i} className="flex justify-between items-center bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-rose-100/60 dark:border-rose-900/20">
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
                          {r.project_code ? `${r.project_code} • ` : ''}{r.sub_risk_name}
                        </span>
                        <span className="font-extrabold text-rose-600 dark:text-rose-400 shrink-0 ml-2">
                          {r.oldScore} → {r.newScore} (+{r.delta})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Top Mitigations */}
              <div className="p-3.5 rounded-xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-100 dark:border-emerald-900/30">
                <span className="text-[11px] font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1 mb-2">
                  <CheckCircle2 size={13} /> Top Successfully Mitigated
                </span>
                {insights.topMitigated.length === 0 ? (
                  <p className="text-[11px] text-slate-400 italic">No risks showed score reductions.</p>
                ) : (
                  <ul className="space-y-1.5 text-[11px]">
                    {insights.topMitigated.map((r, i) => (
                      <li key={i} className="flex justify-between items-center bg-white/70 dark:bg-slate-900/60 px-2.5 py-1.5 rounded-lg border border-emerald-100/60 dark:border-emerald-900/20">
                        <span className="font-bold text-slate-800 dark:text-slate-200 truncate max-w-[240px]">
                          {r.project_code ? `${r.project_code} • ` : ''}{r.sub_risk_name}
                        </span>
                        <span className="font-extrabold text-emerald-600 dark:text-emerald-400 shrink-0 ml-2">
                          {r.oldScore} → {r.newScore} ({r.delta})
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Diff Result Table */}
        {diffResult && (
          <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden shadow-xs">
            <div className="bg-slate-50 dark:bg-slate-800/60 px-4 py-2.5 text-[11px] font-bold text-slate-600 dark:text-slate-300 border-b border-slate-200 dark:border-slate-800 flex justify-between items-center">
              <span>
                Comparing {diffResult.date_a} &rarr; {diffResult.date_b} ({diffResult.project_name || 'All Projects'})
              </span>
              <span className="text-slate-400 font-normal">
                {diffResult.results.length} item{diffResult.results.length === 1 ? '' : 's'} recorded
              </span>
            </div>
            {diffResult.results.length === 0 ? (
              <p className="px-4 py-10 text-center font-bold text-slate-400 text-[12px]">
                No risk or score modifications detected between these two dates.
              </p>
            ) : (
              <div className="table-container custom-scrollbar max-h-[50vh] !rounded-none !border-0 overflow-x-auto">
                <table className="enterprise-table w-full text-left">
                  <thead>
                    <tr>
                      {!compareProject && <th className="px-3 py-2 text-[11px] font-bold">Project</th>}
                      <th className="px-3 py-2 text-[11px] font-bold">Category</th>
                      <th className="px-3 py-2 text-[11px] font-bold">Sub-risk</th>
                      <th className="px-3 py-2 text-[11px] font-bold">Status</th>
                      <th className="px-3 py-2 text-[11px] font-bold">Field</th>
                      <th className="px-3 py-2 text-[11px] font-bold">Previous Value ({diffResult.date_a})</th>
                      <th className="px-3 py-2 text-[11px] font-bold">Latest Value ({diffResult.date_b})</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-[12px]">
                    {diffResult.results.map((entry, groupIdx) => {
                      const rowBg = groupIdx % 2 === 0 ? '' : 'bg-slate-50/50 dark:bg-slate-800/20';
                      if (entry.status !== 'changed') {
                        return (
                          <tr key={`${entry.project_id || ''}-${entry.sub_risk_id}`} className={rowBg}>
                            {!compareProject && (
                              <td className="px-3 py-2 font-black text-slate-800 dark:text-slate-100">
                                {entry.project_code || '-'}
                              </td>
                            )}
                            <td className="px-3 py-2 text-slate-500">{entry.category_name}</td>
                            <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200">{entry.sub_risk_name}</td>
                            <td className="px-3 py-2"><StatusBadge status={entry.status} /></td>
                            <td className="px-3 py-2 text-slate-400 italic">Entire entry</td>
                            <td className="px-3 py-2 text-slate-500" colSpan={2}>
                              {entry.status === 'removed'
                                ? `Active on ${diffResult.date_a} only (Score: ${formatValue('risk_score', entry.old.risk_score)})`
                                : `Added on ${diffResult.date_b} (Score: ${formatValue('risk_score', entry.new.risk_score)})`}
                            </td>
                          </tr>
                        );
                      }
                      return entry.changed_fields.map((field, fieldIdx) => (
                        <tr key={`${entry.project_id || ''}-${entry.sub_risk_id}-${field}`} className={rowBg}>
                          {fieldIdx === 0 && !compareProject ? (
                            <td className="px-3 py-2 font-black text-slate-800 dark:text-slate-100" rowSpan={entry.changed_fields.length}>
                              {entry.project_code || '-'}
                            </td>
                          ) : null}
                          {fieldIdx === 0 ? (
                            <>
                              <td className="px-3 py-2 text-slate-500" rowSpan={entry.changed_fields.length}>{entry.category_name}</td>
                              <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200" rowSpan={entry.changed_fields.length}>{entry.sub_risk_name}</td>
                              <td className="px-3 py-2" rowSpan={entry.changed_fields.length}><StatusBadge status={entry.status} /></td>
                            </>
                          ) : null}
                          <td className="px-3 py-2 text-slate-600 dark:text-slate-400 font-semibold">{FIELD_LABELS[field] || field}</td>
                          <td className="px-3 py-2 text-slate-400 dark:text-slate-500 line-through">{formatValue(field, entry.old[field])}</td>
                          <td className="px-3 py-2 font-bold text-slate-800 dark:text-slate-100">{formatValue(field, entry.new[field])}</td>
                        </tr>
                      ));
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
};

export default CompareSnapshotsModal;
