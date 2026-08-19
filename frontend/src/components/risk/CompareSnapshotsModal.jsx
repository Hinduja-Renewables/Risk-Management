import { useEffect, useState } from 'react';
import axios from 'axios';
import Modal from '../common/Modal';
import SnapshotDatePicker from '../common/SnapshotDatePicker';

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
  return null;
};

const CompareSnapshotsModal = ({ isOpen, onClose, projects }) => {
  const [compareProject, setCompareProject] = useState('');
  const [compareAvailableDates, setCompareAvailableDates] = useState([]);
  const [dateA, setDateA] = useState('');
  const [dateB, setDateB] = useState('');
  const [diffResult, setDiffResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setCompareProject('');
      setCompareAvailableDates([]);
      setDateA('');
      setDateB('');
      setDiffResult(null);
      setError('');
    }
  }, [isOpen]);

  useEffect(() => {
    setDateA('');
    setDateB('');
    setDiffResult(null);
    setError('');
    if (!compareProject) {
      setCompareAvailableDates([]);
      return;
    }
    const loadDates = async () => {
      try {
        const res = await axios.get(`/api/projects/snapshot_dates/?project=${compareProject}`);
        setCompareAvailableDates(res.data);
      } catch (err) {
        console.error('Failed to load snapshot dates for comparison', err);
        setCompareAvailableDates([]);
      }
    };
    loadDates();
  }, [compareProject]);

  const canCompare = compareProject && dateA && dateB && dateA !== dateB;

  const handleCompare = async () => {
    if (!canCompare) return;
    setLoading(true);
    setError('');
    setDiffResult(null);
    try {
      const res = await axios.get('/api/projects/compare_snapshots/', {
        params: { project: compareProject, date_a: dateA, date_b: dateB },
      });
      setDiffResult(res.data);
    } catch (err) {
      setError(err.response?.data?.detail || 'Failed to compare snapshots.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Compare Snapshots" widthClass="max-w-6xl">
      <div className="space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:flex-wrap">
          <div>
            <label className="field-label">Project</label>
            <select
              className="field-input min-w-[220px]"
              value={compareProject}
              onChange={(e) => setCompareProject(e.target.value)}
            >
              <option value="">Select a project</option>
              {projects.map((item) => (
                <option key={item.id} value={item.id}>{item.code} - {item.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">From</label>
            <SnapshotDatePicker value={dateA} onChange={setDateA} availableDates={compareAvailableDates} />
          </div>
          <div>
            <label className="field-label">To</label>
            <SnapshotDatePicker value={dateB} onChange={setDateB} availableDates={compareAvailableDates} />
          </div>
          <button
            type="button"
            disabled={!canCompare || loading}
            onClick={handleCompare}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 disabled:cursor-not-allowed px-4 py-2.5 text-[12px] font-bold text-white shadow-sm"
          >
            {loading ? 'Comparing...' : 'Compare'}
          </button>
        </div>

        {error && (
          <div className="rounded-md bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 px-3 py-2 text-[12px] font-semibold text-rose-700 dark:text-rose-400">
            {error}
          </div>
        )}

        {diffResult && (
          <div className="border border-slate-100 dark:border-slate-800 rounded-md overflow-hidden">
            <div className="bg-slate-50 dark:bg-slate-800/50 px-4 py-2 text-[11px] font-bold text-slate-500 dark:text-slate-400 border-b border-slate-100 dark:border-slate-800">
              Comparing {diffResult.date_a} &rarr; {diffResult.date_b}
            </div>
            {diffResult.results.length === 0 ? (
              <p className="px-4 py-8 text-center font-bold text-slate-400 text-[12px]">No changes between these two dates.</p>
            ) : (
              <div className="table-container custom-scrollbar max-h-[50vh] !rounded-none !border-0">
                {/* ponytail: hand-rolled, not DataTable - the rowSpan grouping per
                    changed risk is the point here, and DataTable renders flat rows.
                    Uses the shared .enterprise-table shell so it still matches. */}
                <table className="enterprise-table w-full">
                  <thead>
                    <tr>
                      <th>Category</th>
                      <th>Sub-risk</th>
                      <th>Field</th>
                      <th>Old Value</th>
                      <th>New Value</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {diffResult.results.map((entry, groupIdx) => {
                      const rowBg = groupIdx % 2 === 0 ? '' : 'bg-slate-50/50 dark:bg-slate-800/20';
                      if (entry.status !== 'changed') {
                        return (
                          <tr key={entry.sub_risk_id} className={rowBg}>
                            <td className="px-3 py-2 text-slate-500">{entry.category_name}</td>
                            <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200">{entry.sub_risk_name}</td>
                            <td className="px-3 py-2"><StatusBadge status={entry.status} /></td>
                            <td className="px-3 py-2 text-slate-500" colSpan={2}>
                              {entry.status === 'removed'
                                ? `Present on ${diffResult.date_a} only (Score: ${formatValue('risk_score', entry.old.risk_score)})`
                                : `Present on ${diffResult.date_b} only (Score: ${formatValue('risk_score', entry.new.risk_score)})`}
                            </td>
                          </tr>
                        );
                      }
                      return entry.changed_fields.map((field, fieldIdx) => (
                        <tr key={`${entry.sub_risk_id}-${field}`} className={rowBg}>
                          {fieldIdx === 0 ? (
                            <>
                              <td className="px-3 py-2 text-slate-500" rowSpan={entry.changed_fields.length}>{entry.category_name}</td>
                              <td className="px-3 py-2 font-bold text-slate-700 dark:text-slate-200" rowSpan={entry.changed_fields.length}>{entry.sub_risk_name}</td>
                            </>
                          ) : null}
                          <td className="px-3 py-2 text-slate-500 font-semibold">{FIELD_LABELS[field] || field}</td>
                          <td className="px-3 py-2 text-slate-500 line-through">{formatValue(field, entry.old[field])}</td>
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
