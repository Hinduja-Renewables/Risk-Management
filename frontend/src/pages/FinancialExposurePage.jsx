import { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { X } from 'lucide-react';
import PageTitleBar from '../components/common/PageTitleBar';
import MultiSelect from '../components/common/MultiSelect';
import { useAuth } from '../contexts/AuthContext';
import { matchesRiskFilters } from '../utils/riskFilters';
import { EXPOSURE_BANDS, exposureBandFor } from '../utils/financialExposure';

// Same severity bands as ProjectRiskSheet, so the same risk reads the same here.
const intensityOf = (score) => (score >= 3.5 ? 'Critical' : score >= 2.8 ? 'High' : score >= 2.0 ? 'Medium' : 'Low');
const INTENSITIES = ['Critical', 'High', 'Medium', 'Low'];

const uniqueSorted = (values, compare = (a, b) => String(a).localeCompare(String(b))) =>
  [...new Set(values.filter(Boolean))].sort(compare).map((v) => ({ id: v, label: v }));

const FinancialExposurePage = () => {
  const { canView } = useAuth();
  const [risks, setRisks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [projectFilter, setProjectFilter] = useState([]);
  const [intensityFilter, setIntensityFilter] = useState([]);
  const [ownerFilter, setOwnerFilter] = useState([]);
  const [categoryFilter, setCategoryFilter] = useState([]);

  useEffect(() => {
    if (!canView('financial_exposure')) {
      setLoading(false);
      return;
    }
    Promise.all([axios.get('/api/risks/'), axios.get('/api/projects/')])
      .then(([riskRes, projectRes]) => {
        setRisks(riskRes.data);
        setProjects(projectRes.data);
      })
      .finally(() => setLoading(false));
  }, [canView]);

  const rows = useMemo(() => {
    const projectById = new Map(projects.map((p) => [String(p.id), p]));
    return risks
      .filter((r) => r.financial_impact !== null && r.financial_impact !== undefined)
      .map((r) => {
        const project = projectById.get(String(r.project));
        const score = Number(r.risk_score);
        const impactCr = Number(r.financial_impact);
        return {
          id: r.id,
          projectId: r.project,
          project: project?.code || '',
          projectName: project?.name || '',
          subRisk: r.sub_risk_details?.name || '',
          category: r.category_name || '',
          owner: r.owner_name || '',
          intensity: intensityOf(score),
          score,
          impactCr,
          band: exposureBandFor(impactCr),
        };
      });
  }, [risks, projects]);

  // Options come from every quantified risk, not the filtered set, so a facet
  // never hides the value you just picked.
  const projectOptions = uniqueSorted(rows.map((r) => r.project));
  const intensityOptions = INTENSITIES.filter((i) => rows.some((r) => r.intensity === i)).map((v) => ({ id: v, label: v }));
  const ownerOptions = uniqueSorted(rows.map((r) => r.owner));
  const categoryOptions = uniqueSorted(rows.map((r) => r.category));

  const filtered = rows
    .filter((row) => (projectFilter.length === 0 || projectFilter.includes(row.project))
      && matchesRiskFilters(row, { intensity: intensityFilter, dept: ownerFilter, category: categoryFilter }))
    .sort((a, b) => b.impactCr - a.impactCr);

  const activeFilterCount = projectFilter.length + intensityFilter.length + ownerFilter.length + categoryFilter.length;
  const clearFilters = () => {
    setProjectFilter([]);
    setIntensityFilter([]);
    setOwnerFilter([]);
    setCategoryFilter([]);
  };

  const totalCr = filtered.reduce((sum, r) => sum + r.impactCr, 0);
  const largest = filtered[0];
  const histogram = EXPOSURE_BANDS.map((band) => ({
    name: band.label,
    count: filtered.filter((r) => r.band === band.label).length,
  }));

  if (!canView('financial_exposure')) {
    return (
      <div className="space-y-6 pb-8">
        <PageTitleBar
          title="Financial Exposure"
          subtitle="Quantified risks across all projects, by potential liability"
        />
        <div className="flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-slate-900 rounded-md border border-enterprise-line">
          <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2">Access Denied</h2>
          <p className="text-slate-600 dark:text-slate-400">
            You do not have the required permissions to view Financial Exposure. Please contact your system administrator.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-8">
      <PageTitleBar
        title="Financial Exposure"
        subtitle="Quantified risks across all projects, by potential liability"
      />

      {loading ? (
        <p className="text-sm text-slate-500">Loading…</p>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-md border border-enterprise-line bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Total exposure</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">INR {totalCr.toFixed(2)} Cr</p>
            </div>
            <div className="rounded-md border border-enterprise-line bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Risks counted</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {filtered.length}
                {activeFilterCount > 0 && <span className="text-base font-bold text-slate-400"> of {rows.length}</span>}
              </p>
            </div>
            <div className="rounded-md border border-enterprise-line bg-white dark:bg-slate-900 p-4">
              <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Largest single risk</p>
              <p className="text-2xl font-black text-slate-900 dark:text-white">
                {largest ? `INR ${largest.impactCr.toFixed(2)} Cr` : '—'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <div className="w-52">
              <MultiSelect options={projectOptions} selected={projectFilter} onChange={setProjectFilter} placeholder="All Projects" />
            </div>
            <div className="w-44">
              <MultiSelect options={intensityOptions} selected={intensityFilter} onChange={setIntensityFilter} placeholder="All Severities" />
            </div>
            <div className="w-52">
              <MultiSelect options={ownerOptions} selected={ownerFilter} onChange={setOwnerFilter} placeholder="All Owners" />
            </div>
            <div className="w-52">
              <MultiSelect options={categoryOptions} selected={categoryFilter} onChange={setCategoryFilter} placeholder="All Categories" />
            </div>
            {activeFilterCount > 0 && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex items-center gap-1 text-[12px] font-bold text-slate-500 hover:text-blue-600 dark:text-slate-400 dark:hover:text-blue-400 transition"
              >
                <X size={14} /> Clear ({activeFilterCount})
              </button>
            )}
          </div>

          <div className="rounded-md border border-enterprise-line bg-white dark:bg-slate-900 p-4">
            <p className="text-sm font-bold text-slate-900 dark:text-white mb-2">Risks by financial impact</p>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={histogram} margin={{ top: 20, right: 16, left: 0, bottom: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border-light)" />
                  <XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fontSize: 12, fontWeight: 700, fill: 'var(--text-muted)' }} />
                  <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                  <Tooltip cursor={{ fill: 'transparent' }} />
                  <Bar dataKey="count" name="Risks" radius={[8, 8, 0, 0]} animationDuration={800}>
                    {histogram.map((entry) => <Cell key={entry.name} fill="#3b82f6" />)}
                    <LabelList dataKey="count" position="top" style={{ fontSize: 12, fontWeight: 900, fill: 'var(--text-main)' }} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-md border border-enterprise-line bg-white dark:bg-slate-900 overflow-x-auto">
            {filtered.length === 0 ? (
              <p className="p-6 text-sm text-slate-500">
                {rows.length === 0 ? 'No risks have a financial impact recorded yet.' : 'No risks match the current filters.'}
              </p>
            ) : (
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-[11px] uppercase tracking-wide text-slate-500 border-b border-enterprise-line">
                    <th className="px-4 py-3 font-bold">Project</th>
                    <th className="px-4 py-3 font-bold">Sub-risk</th>
                    <th className="px-4 py-3 font-bold">Owner</th>
                    <th className="px-4 py-3 font-bold">Severity</th>
                    <th className="px-4 py-3 font-bold text-right">Impact (Cr)</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((row) => (
                    <tr key={row.id} className="border-b border-enterprise-line last:border-0">
                      <td className="px-4 py-3">
                        <Link to={`/projects/${row.projectId}/risks`} className="font-bold text-blue-600 hover:underline">{row.project}</Link>
                        <span className="block text-[11px] text-slate-500">{row.projectName}</span>
                      </td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.subRisk}</td>
                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300">{row.owner}</td>
                      <td className="px-4 py-3 font-bold text-slate-700 dark:text-slate-300">{row.intensity}</td>
                      <td className="px-4 py-3 text-right font-black text-slate-900 dark:text-white">{row.impactCr.toFixed(2)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default FinancialExposurePage;
